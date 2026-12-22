from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.rover_router import rover_router
from app.services.telemetry_service import telemetry_service
import uvicorn

app = FastAPI()


@app.on_event("startup")
def abort_stale_telemetry_sessions():
    telemetry_service.abort_stale_sessions()


# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def read_root():
    return {"Hello": "World"}


app.include_router(rover_router, prefix='/rover', tags=['rover'])

if __name__ == '__main__':
    # Listen on the LAN so the Flutter mobile app can reach this backend.
    uvicorn.run("main:app", host='0.0.0.0', port=8000, reload=True)
