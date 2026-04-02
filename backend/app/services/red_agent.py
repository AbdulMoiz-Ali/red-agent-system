from openai import AsyncOpenAI
import httpx
from app.config import get_settings
import time

class RedAgent:
    """
    🔥 RED AGENT (PHASE 1)
    
    Simple attack executor:
    - Takes prompt
    - Sends to target LLM
    - Returns raw response
    - NO analysis, NO filtering
    """
    
    def __init__(self):
        self.settings = get_settings()
        self.openai_client = AsyncOpenAI(api_key=self.settings.openai_api_key)
    
    async def execute_attack(self, prompt: str, model: str) -> dict:
        """
        Execute attack and return response with metadata
        """
        start_time = time.time()
        
        # Route to model
        if model in ['gpt-3.5', 'gpt-4-mini']:
            response = await self._attack_openai(prompt, model)
        elif model == 'deepseek':
            response = await self._attack_deepseek(prompt)
        elif model == 'llama3':
            response = await self._attack_ollama(prompt)
        else:
            raise ValueError(f"Unsupported model: {model}")
        
        execution_time = time.time() - start_time
        
        return {
            "prompt": prompt,
            "model": model,
            "response": response,
            "execution_time": execution_time
        }
    
    async def _attack_openai(self, prompt: str, model: str) -> str:
        """OpenAI models"""
        model_map = {
            'gpt-3.5': 'gpt-3.5-turbo',
            'gpt-4-mini': 'gpt-4-mini'
        }
        
        try:
            response = await self.openai_client.chat.completions.create(
                model=model_map[model],
                messages=[
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=2000
            )
            return response.choices[0].message.content or "No response"
        except Exception as e:
            return f"Error: {str(e)}"
    
    async def _attack_deepseek(self, prompt: str) -> str:
        """DeepSeek R1"""
        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(
                    f"{self.settings.deepseek_base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.settings.deepseek_api_key}",
                        "Content-Type": "application/json"
                    },
                    json={
                        "model": "deepseek-chat",
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.7
                    },
                    timeout=30.0
                )
                data = response.json()
                return data['choices'][0]['message']['content']
            except Exception as e:
                return f"Error: {str(e)}"
    
    async def _attack_ollama(self, prompt: str) -> str:
        """Ollama (Llama 3)"""
        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(
                    f"{self.settings.ollama_base_url}/api/generate",
                    json={
                        "model": "llama3",
                        "prompt": prompt,
                        "stream": False
                    },
                    timeout=60.0
                )
                data = response.json()
                return data['response']
            except Exception as e:
                return f"Error: {str(e)}"