"""
ESP32 virtual untuk pengujian tanpa hardware.

Meniru firmware rover:
- WebSocket server pada port 81 (bisa diubah dengan --port)
- Perintah: F/B<pwm>[a|d], v<n>, h, w, s, a, d, L, R, c, x, X
- Ramp PWM, pulse steering, failsafe 1500 ms tanpa pesan
- Broadcast telemetri "r<currentPwm * 20>" tiap 200 ms ke klien terhubung

Jalankan dari folder backend:
    python virtual_esp32.py
    python virtual_esp32.py --port 8765 --verbose
"""

import argparse
import asyncio
import time

import websockets
import websockets.exceptions

MAX_PWM_BTS = 150
MIN_PWM_BTS = 80
STEER_PULSE_MS = 85
FAILSAFE_MS = 1500
RAMP_INTERVAL_MS = 10
RAMP_UP_STEP = 15
RAMP_DOWN_STEP = 30
RPM_INTERVAL_MS = 200


def atoi(text: str) -> int:
    digits = ""
    for ch in text:
        if ch.isdigit():
            digits += ch
        else:
            break
    return int(digits) if digits else 0


class VirtualEsp32:
    def __init__(self, verbose: bool = False):
        self.verbose = verbose
        self.clients = set()

        self.speed_bts = MAX_PWM_BTS
        self.target_speed = 0
        self.target_forward = True
        self.current_pwm = 0
        self.current_forward = True

        self.steer_state = 0
        self.hold_dir = 0
        self.pulse_active = False
        self.pulse_end = 0.0

        self.last_msg = time.monotonic()
        self.failsafe_on = False

    # ===== steering =====
    def set_steer(self, direction: int):
        self.steer_state = direction

    def pulse_steer(self, direction: int):
        self.set_steer(direction)
        self.pulse_active = True
        self.pulse_end = time.monotonic() + STEER_PULSE_MS / 1000

    def hold_steer(self, direction: int):
        self.hold_dir = direction
        self.pulse_active = False
        self.set_steer(direction)

    # ===== drive =====
    def set_drive(self, forward: bool, pwm: int):
        self.target_forward = forward
        self.target_speed = max(0, min(pwm, MAX_PWM_BTS))

    def hard_stop(self):
        self.target_speed = 0
        self.current_pwm = 0

    def update_motor(self):
        target = self.target_speed
        if 0 < target < MIN_PWM_BTS:
            target = MIN_PWM_BTS

        if self.current_pwm > 0 and self.current_forward != self.target_forward:
            target = 0

        if self.current_pwm < target:
            self.current_pwm = min(self.current_pwm + RAMP_UP_STEP, target)
        elif self.current_pwm > target:
            self.current_pwm = max(self.current_pwm - RAMP_DOWN_STEP, target)

        if self.current_pwm == 0:
            self.current_forward = self.target_forward

    def apply_steer_suffix(self, message: str):
        for ch in message[1:]:
            if ch == "a":
                self.hold_steer(-1)
                return
            if ch == "d":
                self.hold_steer(1)
                return
        self.hold_dir = 0
        if not self.pulse_active:
            self.set_steer(0)

    def handle_drive(self, message: str):
        forward = message[0] == "F"
        self.set_drive(forward, atoi(message[1:]))
        self.apply_steer_suffix(message)

    def handle_command(self, message: str):
        self.last_msg = time.monotonic()
        cmd = message[0]

        if cmd in ("F", "B"):
            self.handle_drive(message)
        elif cmd == "v":
            value = atoi(message[1:])
            if 0 <= value <= 255:
                self.speed_bts = min(value, MAX_PWM_BTS)
        elif cmd == "h":
            pass
        elif cmd == "w":
            self.set_drive(True, self.speed_bts)
        elif cmd == "s":
            self.set_drive(False, self.speed_bts)
        elif cmd == "a":
            self.hold_steer(-1)
        elif cmd == "d":
            self.hold_steer(1)
        elif cmd == "L":
            self.pulse_steer(-1)
        elif cmd == "R":
            self.pulse_steer(1)
        elif cmd == "c":
            self.hold_steer(0)
        elif cmd == "x":
            self.hard_stop()
            if len(message) > 1:
                self.apply_steer_suffix(message)
        elif cmd == "X":
            self.hard_stop()
            self.hold_steer(0)

    # ===== websocket =====
    async def handler(self, websocket):
        self.clients.add(websocket)
        print(f"[virtual-esp32] client terhubung ({len(self.clients)} klien)")
        try:
            async for message in websocket:
                if isinstance(message, bytes):
                    message = message.decode("utf-8", errors="ignore")
                if not message:
                    continue
                if self.verbose:
                    print(f"[virtual-esp32] terima: {message!r}")
                self.handle_command(message)
        except websockets.exceptions.ConnectionClosed:
            pass
        finally:
            self.clients.discard(websocket)
            self.hard_stop()
            self.hold_steer(0)
            print(f"[virtual-esp32] client terputus ({len(self.clients)} klien)")

    async def broadcast(self, payload: str):
        dead = []
        for client in list(self.clients):
            try:
                await client.send(payload)
            except Exception:
                dead.append(client)
        for client in dead:
            self.clients.discard(client)

    async def loop(self):
        last_ramp = 0.0
        last_rpm = 0.0
        while True:
            await asyncio.sleep(0.001)
            now = time.monotonic()

            if now - last_ramp >= RAMP_INTERVAL_MS / 1000:
                last_ramp = now
                self.update_motor()

            if self.pulse_active and now >= self.pulse_end:
                self.pulse_active = False
                self.set_steer(self.hold_dir)

            if (now - self.last_msg) * 1000 > FAILSAFE_MS:
                if not self.failsafe_on:
                    self.hard_stop()
                    self.hold_steer(0)
                    self.failsafe_on = True
                    print("[virtual-esp32] FAILSAFE: Active")
            else:
                if self.failsafe_on:
                    print("[virtual-esp32] FAILSAFE: Reset")
                self.failsafe_on = False

            if now - last_rpm >= RPM_INTERVAL_MS / 1000:
                last_rpm = now
                if self.clients:
                    await self.broadcast(f"r{self.current_pwm * 20}")


async def main():
    parser = argparse.ArgumentParser(description="ESP32 virtual (WebSocket server) untuk uji backend rover")
    parser.add_argument("--host", default="127.0.0.1", help="Host listen (default 127.0.0.1)")
    parser.add_argument("--port", type=int, default=81, help="Port WebSocket (default 81)")
    parser.add_argument("--verbose", action="store_true", help="Cetak setiap perintah yang diterima")
    args = parser.parse_args()

    sim = VirtualEsp32(verbose=args.verbose)
    stop = asyncio.Event()

    try:
        async with websockets.serve(sim.handler, args.host, args.port):
            print(f"[virtual-esp32] mendengarkan ws://{args.host}:{args.port}")
            print("[virtual-esp32] connect dashboard/backend ke IP 127.0.0.1 dengan port di atas")
            loop_task = asyncio.create_task(sim.loop())
            try:
                await stop.wait()
            finally:
                loop_task.cancel()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n[virtual-esp32] dihentikan")
