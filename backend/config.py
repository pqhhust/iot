import os

class Config:
    """Application configuration settings"""
    # ThingsBoard settings
    THINGSBOARD_HOST = os.getenv("THINGSBOARD_HOST", "https://demo.thingsboard.io")
    ACCESS_TOKEN = os.getenv("THINGSBOARD_TOKEN", "YVKIL5oSzElbhzYShzO7")
    
    # MQTT Broker settings
    MQTT_BROKER = os.getenv("MQTT_BROKER", "192.168.1.95")
    MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
    MQTT_TOPIC_SENSOR = "esp32/sensor"
    MQTT_TOPIC_PUMP = "esp32/pump"
    
    # Database settings (PostgreSQL via Docker)
    DATABASE_URI = os.getenv("DATABASE_URI", "postgresql://iot_user:iot_password@localhost:5432/iot_farm_db")
    
    # Application settings
    HUMIDITY_THRESHOLD = 50
    REQUEST_TIMEOUT = 5
    DEBUG_MODE = False
    HISTORY_LIMIT = 100