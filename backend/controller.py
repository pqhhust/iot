from fastapi import FastAPI, Request, HTTPException
from fastapi.staticfiles import StaticFiles
import uvicorn
import logging
from config import Config
from models import SensorDataStore
from routes import router, init_routes
from mqtt_handler import MQTTHandler

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def create_app():
    config = Config()
    data_store = SensorDataStore(config.DATABASE_URI, config.HISTORY_LIMIT)
    data_store.init_db()
    
    mqtt_handler = MQTTHandler(config, data_store)
    mqtt_handler.connect()
    
    fastapi_app = FastAPI(title="IoT Smart Farm Dashboard")
    init_routes(data_store, config, mqtt_handler)
    fastapi_app.include_router(router)
    
    # Serve static files
    fastapi_app.mount("/static", StaticFiles(directory="static"), name="static")
    
    # Exception handlers
    @fastapi_app.exception_handler(404)
    async def not_found(request: Request, exc):
        return {"error": "not_found", "message": "The requested resource was not found"}
    
    @fastapi_app.exception_handler(500)
    async def internal_error(request: Request, exc):
        return {"error": "internal_error", "message": "An internal server error occurred"}
    
    @fastapi_app.exception_handler(405)
    async def method_not_allowed(request: Request, exc):
        return {"error": "method_not_allowed", "message": "The method is not allowed for this endpoint"}
    
    return fastapi_app, mqtt_handler

if __name__ == '__main__':
    app, mqtt_handler = create_app()
    logger.info("=" * 60)
    logger.info("IoT Smart Farm Dashboard - FastAPI Server")
    logger.info("=" * 60)
    try:
        uvicorn.run(app, host="0.0.0.0", port=8000)
    finally:
        mqtt_handler.disconnect()