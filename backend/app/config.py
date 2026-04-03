from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    victoriametrics_url: str = "http://localhost:8428"
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    chromadb_host: str = "localhost"
    chromadb_port: int = 8000
    log_level: str = "info"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173"]

    class Config:
        env_file = ".env"


settings = Settings()
