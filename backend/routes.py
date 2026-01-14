from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional
import requests
import logging
import os
from utils import parse_float, determine_pump_status

logger = logging.getLogger(__name__)

router = APIRouter()

# Injected dependencies
data_store = None
config = None
mqtt_handler = None

def init_routes(app_data_store, app_config, app_mqtt_handler):
    global data_store, config, mqtt_handler
    data_store = app_data_store
    config = app_config
    mqtt_handler = app_mqtt_handler

# Pydantic models
class SensorDataModel(BaseModel):
    temperature: float
    humidity: float

class PumpControlModel(BaseModel):
    status: str  # "on" or "off"

class RPCModel(BaseModel):
    command: str

# Serve index.html
@router.get("/")
async def index():
    index_path = os.path.join("static", "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    raise HTTPException(404, {"error": "not_found"})

# API Routes
@router.get("/api/latest")
async def get_latest():
    return data_store.get_latest()

@router.get("/api/history")
async def get_history():
    return {"history": data_store.get_history()}

@router.get("/api/config")
async def get_config():
    return {
        "humidity_threshold": config.HUMIDITY_THRESHOLD,
        "thingsboard_host": config.THINGSBOARD_HOST,
        "mqtt_broker": config.MQTT_BROKER,
        "mqtt_connected": mqtt_handler.connected
    }

@router.get("/api/mqtt-status")
async def get_mqtt_status():
    return {"connected": mqtt_handler.connected, "broker": config.MQTT_BROKER, "port": config.MQTT_PORT}

@router.post("/data")
async def handle_sensor_data(data: SensorDataModel):
    temperature = data.temperature
    humidity = data.humidity
    pump_status = determine_pump_status(humidity, config.HUMIDITY_THRESHOLD)
    data_store.update(temperature, humidity, pump_status)
    return {"Pump": pump_status}

@router.post("/rpc")
async def handle_rpc(rpc: RPCModel):
    commands = {
        "get_status": lambda: {"status": "running", "mqtt_connected": mqtt_handler.connected},
        "get_config": lambda: {"threshold": config.HUMIDITY_THRESHOLD},
        "get_latest": lambda: data_store.get_latest()
    }
    if rpc.command in commands:
        return commands[rpc.command]()
    raise HTTPException(400, {"error": "unknown_command"})

@router.post("/api/pump/control")
async def control_pump(pump: PumpControlModel):
    status = pump.status.lower()
    if status not in ["on", "off"]:
        raise HTTPException(400, {"error": "invalid_status"})
    if mqtt_handler.connected:
        mqtt_handler.publish_pump_command(status)
        data_store.update_pump_status(status)
        return {"status": "success", "pump": status, "method": "mqtt"}
    raise HTTPException(503, {"error": "MQTT not connected"})

@router.get("/api/check-connection")
async def check_connection():
    try:
        response = requests.get("https://www.google.com", timeout=config.REQUEST_TIMEOUT)
        if response.status_code == 200:
            latency = round(response.elapsed.total_seconds() * 1000, 2)
            return {"connection": "ok", "latency_ms": latency}
        return {"connection": "failed", "status_code": response.status_code}
    except Exception as e:
        return {"connection": "failed", "error": str(e)}

@router.post("/api/send-to-cloud")
async def send_to_cloud(data: Optional[SensorDataModel] = None):
    if not data:
        latest = data_store.get_latest()
        data_dict = {"temperature": latest["temperature"], "humidity": latest["humidity"]}
    else:
        data_dict = data.dict()
    url = f"{config.THINGSBOARD_HOST}/api/v1/{config.ACCESS_TOKEN}/telemetry"
    try:
        response = requests.post(url, json=data_dict, timeout=config.REQUEST_TIMEOUT)
        if response.status_code in [200, 204]:
            return {"status": "success", "message": "Data sent to ThingsBoard"}
        return {"status": "error", "code": response.status_code, "details": response.text}
    except Exception as e:
        return {"status": "error", "details": str(e)}

# Serve favicon
@router.get("/favicon.ico")
async def favicon():
    favicon_path = os.path.join("static", "favicon.ico")
    if os.path.exists(favicon_path):
        return FileResponse(favicon_path)
    # Return a default or 404 if not found
    raise HTTPException(404, {"error": "favicon_not_found"})