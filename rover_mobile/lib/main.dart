import 'dart:convert';
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:web_socket_channel/web_socket_channel.dart';

const ink = Color(0xFFE7EDF5);
const muted = Color(0xFF8A99AD);
const panel = Color(0xFF111A27);
const panelAlt = Color(0xFF182536);
const cyan = Color(0xFF37D6D0);
const orange = Color(0xFFFFA24D);
const danger = Color(0xFFFF5F6D);

void main() => runApp(const RoverApp());

class RoverApp extends StatelessWidget {
  const RoverApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        debugShowCheckedModeBanner: false,
        title: 'ROVER IWILL',
        theme: ThemeData(
          brightness: Brightness.dark,
          scaffoldBackgroundColor: const Color(0xFF080D14),
          colorScheme: ColorScheme.fromSeed(seedColor: cyan, brightness: Brightness.dark),
          useMaterial3: true,
        ),
        home: const RoverDashboard(),
      );
}

class RoverDashboard extends StatefulWidget {
  const RoverDashboard({super.key});

  @override
  State<RoverDashboard> createState() => _RoverDashboardState();
}

class _RoverDashboardState extends State<RoverDashboard> {
  String backendUrl = 'http://192.168.1.100:8000';
  String cameraIp = '10.42.0.1';
  WebSocketChannel? socket;
  Timer? pollTimer;
  bool connected = false;
  bool connecting = false;
  int speed = 80;
  int targetSpeed = 0;
  int rpm = 0;
  String action = 'STOP';
  String? error;

  @override
  void initState() {
    super.initState();
    pollTimer = Timer.periodic(const Duration(seconds: 2), (_) => getStatus());
    getStatus();
  }

  @override
  void dispose() {
    pollTimer?.cancel();
    socket?.sink.close();
    super.dispose();
  }

  Uri url(String path) => Uri.parse('$backendUrl$path');

  void applyStatus(Map<String, dynamic> data) {
    if (!mounted) return;
    setState(() {
      connected = data['connected'] == true;
      connecting = data['connecting'] == true;
      action = (data['current_action'] ?? 'STOP').toString();
      targetSpeed = (data['target_speed'] as num?)?.toInt() ?? 0;
      speed = (data['speed_bts'] as num?)?.toInt() ?? speed;
      rpm = (data['rpm'] as num?)?.toInt() ?? 0;
      error = data['error']?.toString();
    });
  }

  Future<void> getStatus() async {
    try {
      final response = await http.get(url('/rover/status')).timeout(const Duration(seconds: 3));
      if (response.statusCode == 200) applyStatus(jsonDecode(response.body) as Map<String, dynamic>);
    } catch (_) {
      if (mounted && !connected) setState(() => error = 'Backend belum dapat diakses');
    }
  }

  Future<void> openSocket() async {
    socket?.sink.close();
    final wsUrl = backendUrl.replaceFirst('https://', 'wss://').replaceFirst('http://', 'ws://');
    try {
      final channel = WebSocketChannel.connect(Uri.parse('$wsUrl/rover/ws'));
      socket = channel;
      await channel.ready;
      channel.stream.listen((event) {
        final message = jsonDecode(event.toString()) as Map<String, dynamic>;
        if (message['type'] == 'status') applyStatus(message['data'] as Map<String, dynamic>);
      }, onError: (_) {}, onDone: () => socket = null);
    } catch (_) {
      socket = null;
    }
  }

  Future<void> send(String command) async {
    if (socket != null) {
      socket!.sink.add(jsonEncode({'action': 'command', 'command': command}));
    } else {
      try {
        await http.post(url('/rover/command'), headers: {'Content-Type': 'application/json'}, body: jsonEncode({'command': command}));
      } catch (_) {}
    }
    await getStatus();
  }

  Future<void> connectRover() async {
    setState(() { connecting = true; error = null; });
    try {
      final response = await http.post(url('/rover/connect'), headers: {'Content-Type': 'application/json'}, body: jsonEncode({'ip': '192.168.1.132', 'port': 81})).timeout(const Duration(seconds: 5));
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      applyStatus(body['status'] as Map<String, dynamic>);
      await openSocket();
    } catch (_) {
      setState(() { connecting = false; error = 'Gagal terhubung ke backend'; });
    }
  }

  Future<void> showSettings() async {
    final backend = TextEditingController(text: backendUrl);
    final camera = TextEditingController(text: cameraIp);
    await showDialog<void>(context: context, builder: (context) => AlertDialog(
          title: const Text('Pengaturan koneksi'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: backend, decoration: const InputDecoration(labelText: 'URL backend', hintText: 'http://IP-KOMPUTER:8000')),
            TextField(controller: camera, decoration: const InputDecoration(labelText: 'IP Raspberry Pi', hintText: '10.42.0.1')),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: const Text('BATAL')),
            ElevatedButton(onPressed: () { setState(() { backendUrl = backend.text.trim().replaceAll(RegExp(r'/$'), ''); cameraIp = camera.text.trim(); }); Navigator.pop(context); getStatus(); }, child: const Text('SIMPAN')),
          ],
        ));
    backend.dispose();
    camera.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('ROVER IWILL', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.5)), actions: [IconButton(onPressed: showSettings, icon: const Icon(Icons.settings_outlined))]),
        body: SafeArea(child: RefreshIndicator(onRefresh: getStatus, child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 28), children: [
          connectionCard(),
          const SizedBox(height: 14),
          cameraCard('KAMERA DEPAN', 'video1'),
          const SizedBox(height: 12),
          cameraCard('KAMERA BELAKANG', 'video2'),
          const SizedBox(height: 14),
          telemetryCard(),
          const SizedBox(height: 14),
          controlCard(),
        ]))),
      );

  Widget connectionCard() => card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Icon(Icons.circle, size: 11, color: connected ? cyan : danger), const SizedBox(width: 8), Text(connected ? 'ESP32 TERHUBUNG' : 'ESP32 TERPUTUS', style: TextStyle(color: connected ? cyan : danger, fontWeight: FontWeight.bold)), const Spacer(), IconButton(onPressed: connecting ? null : connectRover, icon: Icon(connecting ? Icons.sync : Icons.link, color: orange))]),
        Text(backendUrl, style: const TextStyle(color: muted, fontSize: 12)),
        if (error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(error!, style: const TextStyle(color: danger, fontSize: 12))),
      ]));

  Widget cameraCard(String title, String endpoint) => card(
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(color: muted, fontSize: 11, letterSpacing: 1.3, fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          AspectRatio(
            aspectRatio: 16 / 9,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: Image.network(
                'http://$cameraIp:5000/$endpoint',
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => Container(
                  color: Colors.black,
                  child: const Center(child: Icon(Icons.videocam_off_outlined, color: muted, size: 34)),
                ),
              ),
            ),
          ),
        ]),
      );

  Widget telemetryCard() => card(Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [metric('AKSI', action), metric('TARGET', '$targetSpeed'), metric('RPM', '$rpm')]));
  Widget metric(String label, String value) => Column(children: [Text(label, style: const TextStyle(color: muted, fontSize: 10)), const SizedBox(height: 5), Text(value, style: const TextStyle(color: ink, fontWeight: FontWeight.bold, fontSize: 16))]);

  Widget controlCard() => card(Column(children: [
        Row(children: [const Text('KONTROL ROVER', style: TextStyle(fontWeight: FontWeight.bold, letterSpacing: 1.1)), const Spacer(), Text('$speed PWM', style: const TextStyle(color: orange, fontWeight: FontWeight.bold))]),
        Slider(value: speed.toDouble(), min: 0, max: 150, divisions: 15, activeColor: orange, onChanged: (value) => setState(() => speed = value.round()), onChangeEnd: (_) => send('v$speed')),
        const SizedBox(height: 6),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [driveButton(Icons.turn_left, 'L', 'PULSE KIRI'), const SizedBox(width: 12), driveButton(Icons.arrow_upward, 'w', 'MAJU'), const SizedBox(width: 12), driveButton(Icons.turn_right, 'R', 'PULSE KANAN')]),
        const SizedBox(height: 12),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [driveButton(Icons.arrow_back, 'a', 'KIRI'), const SizedBox(width: 12), driveButton(Icons.stop_rounded, 'x', 'STOP', danger), const SizedBox(width: 12), driveButton(Icons.arrow_forward, 'd', 'KANAN')]),
        const SizedBox(height: 12),
        SizedBox(
          width: double.infinity,
          child: FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: danger, foregroundColor: Colors.white, padding: const EdgeInsets.symmetric(vertical: 15)),
            onPressed: () => send('x'),
            icon: const Icon(Icons.warning_amber_rounded),
            label: const Text('EMERGENCY STOP', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ),
      ]));

  Widget driveButton(IconData icon, String command, String label, [Color color = panelAlt]) => Column(children: [Material(color: color, borderRadius: BorderRadius.circular(14), child: InkWell(borderRadius: BorderRadius.circular(14), onTap: () => send(command), child: SizedBox(width: 66, height: 54, child: Icon(icon, color: color == danger ? Colors.white : cyan)))), const SizedBox(height: 4), Text(label, style: const TextStyle(color: muted, fontSize: 9))]);
  Widget card(Widget child) => Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: panel, borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFF223247))), child: child);
}
