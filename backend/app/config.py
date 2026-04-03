from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    victoriametrics_url: str = "http://localhost:8428"
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    chromadb_host: str = "localhost"
    chromadb_port: int = 8000
    log_level: str = "info"
    # Comma-separated list of allowed CORS origins.
    # Example in .env:
    #   CORS_ORIGINS=http://localhost:3000,http://localhost:5173
    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    @property
    def cors_origins_list(self) -> list[str]:
        """Return cors_origins as a parsed list (split on comma)."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
