from pydantic_settings import BaseSettings
from pydantic import Field

class Settings(BaseSettings):
    # OpenAI settings
    use_openai: bool = Field(default=False)
    openai_api_key: str | None = Field(default=None)

    # Ollama / Local Models
    use_ollama: bool = Field(default=True)
    ollama_url: str = Field(default="http://localhost:11434")

    # DeepSeek / Llama Model Names
    llama_model: str = Field(default="llama3.1")
    deepseek_model: str = Field(default="deepseek-r1")

    class Config:
        env_file = ".env"
        extra = "allow"     # <- VERY IMPORTANT


_settings = None

def get_settings():
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings
