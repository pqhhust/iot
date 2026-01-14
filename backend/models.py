from sqlalchemy import create_engine, Column, Integer, Float, String, DateTime, desc, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime
import threading
import logging
logger = logging.getLogger(__name__)

Base = declarative_base()

class SensorData(Base):
    __tablename__ = 'sensor_data'
    id = Column(Integer, primary_key=True)
    temperature = Column(Float, nullable=True)
    humidity = Column(Float, nullable=True)
    pump_status = Column(String(10), default="off")
    last_updated = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class SensorHistory(Base):
    __tablename__ = 'sensor_history'
    id = Column(Integer, primary_key=True)
    temperature = Column(Float, nullable=False)
    humidity = Column(Float, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

class SensorDataStore:
    def __init__(self, database_uri, history_limit=100):
        self.engine = create_engine(database_uri)
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.history_limit = history_limit
        self._lock = threading.Lock()
        
        # Test connection on init
        try:
            with self.engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Database connection successful")
        except Exception as e:
            logger.error(f"Database connection failed: {e}")
            raise
    
    def init_db(self):
        Base.metadata.create_all(bind=self.engine)
    
    def update(self, temperature: float, humidity: float, pump_status: str):
        with self._lock:
            session = self.SessionLocal()
            try:
                # Update or create latest record
                latest = session.query(SensorData).first()
                if latest:
                    latest.temperature = temperature
                    latest.humidity = humidity
                    latest.pump_status = pump_status
                    latest.last_updated = datetime.utcnow()
                else:
                    latest = SensorData(temperature=temperature, humidity=humidity, pump_status=pump_status)
                    session.add(latest)
                
                # Add to history
                history_entry = SensorHistory(temperature=temperature, humidity=humidity)
                session.add(history_entry)
                
                # Maintain history limit
                history_count = session.query(SensorHistory).count()
                if history_count >= self.history_limit:
                    oldest = session.query(SensorHistory).order_by(SensorHistory.timestamp).first()
                    if oldest:
                        session.delete(oldest)
                
                session.commit()
            finally:
                session.close()
    
    def update_pump_status(self, pump_status: str):
        with self._lock:
            session = self.SessionLocal()
            try:
                latest = session.query(SensorData).first()
                if latest:
                    latest.pump_status = pump_status
                    latest.last_updated = datetime.utcnow()
                    session.commit()
            finally:
                session.close()
    
    def get_latest(self) -> dict:
        with self._lock:
            session = self.SessionLocal()
            try:
                latest = session.query(SensorData).first()
                if latest:
                    return {
                        "temperature": latest.temperature,
                        "humidity": latest.humidity,
                        "pump_status": latest.pump_status,
                        "last_updated": latest.last_updated.isoformat() if latest.last_updated else None
                    }
                return {"temperature": None, "humidity": None, "pump_status": "off", "last_updated": None}
            finally:
                session.close()
    
    def get_history(self) -> list:
        with self._lock:
            session = self.SessionLocal()
            try:
                history = session.query(SensorHistory).order_by(desc(SensorHistory.timestamp)).limit(self.history_limit).all()
                return [{"temperature": entry.temperature, "humidity": entry.humidity, "timestamp": entry.timestamp.isoformat()} for entry in reversed(history)]
            finally:
                session.close()