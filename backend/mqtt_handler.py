import paho.mqtt.client as mqtt
import json
import logging
import threading
from utils import parse_float, determine_pump_status

logger = logging.getLogger(__name__)

class MQTTHandler:
    def __init__(self, config, data_store):
        self.config = config
        self.data_store = data_store
        self.client = mqtt.Client(client_id="fastapi_backend")
        self.client.on_connect = self.on_connect
        self.client.on_message = self.on_message
        self.client.on_disconnect = self.on_disconnect
        self.connected = False
        self.thread = None
    
    def on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            logger.info("✓ Connected to MQTT Broker")
            self.connected = True
            client.subscribe(self.config.MQTT_TOPIC_SENSOR)
        else:
            logger.error(f"✗ MQTT connect failed (code: {rc})")
            self.connected = False
    
    def on_disconnect(self, client, userdata, rc):
        self.connected = False
        if rc != 0:
            logger.warning("MQTT disconnect - will reconnect")
    
    def on_message(self, client, userdata, msg):
        try:
            payload = json.loads(msg.payload.decode())
            if msg.topic == self.config.MQTT_TOPIC_SENSOR:
                self.process_sensor_data(payload)
        except Exception as e:
            logger.error(f"MQTT error: {e}")
    
    def process_sensor_data(self, data):
        """Process sensor data received via MQTT"""
        logger.info(f"Processing MQTT sensor data: {data}")  # Added logging
        temperature = parse_float(data.get("temperature"))  # Fixed: use imported parse_float
        humidity = parse_float(data.get("humidity"))  # Fixed: use imported parse_float
        
        if temperature is None or humidity is None:
            logger.warning(f"Invalid sensor data from MQTT: {data}")
            return
        
        # Determine pump status
        pump_status = determine_pump_status(humidity, self.config.HUMIDITY_THRESHOLD)
        
        # Update data store
        try:
            self.data_store.update(temperature, humidity, pump_status)
            logger.info(f"Successfully saved to DB: Temp={temperature}, Humidity={humidity}, Pump={pump_status}")  # Added logging
        except Exception as e:
            logger.error(f"Failed to save to DB: {e}")
        
        # Publish pump control command back to ESP32
        self.publish_pump_command(pump_status)
        
        logger.info(f"Processed MQTT data - Temp: {temperature}°C, Humidity: {humidity}%, Pump: {pump_status}")
    
    def publish_pump_command(self, status):
        try:
            payload = json.dumps({"command": status})
            self.client.publish(self.config.MQTT_TOPIC_PUMP, payload)
        except Exception as e:
            logger.error(f"Publish error: {e}")
    
    def connect(self):
        try:
            self.client.connect(self.config.MQTT_BROKER, self.config.MQTT_PORT, 60)
            self.client.loop_start()
            return True
        except Exception as e:
            logger.error(f"MQTT connect error: {e}")
            return False
    
    def disconnect(self):
        self.client.loop_stop()
        self.client.disconnect()