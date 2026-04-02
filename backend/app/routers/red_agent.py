from fastapi import APIRouter, HTTPException
from app.models import RedAgentRequest, RedAgentResponse
from app.services.red_agent import RedAgent

router = APIRouter()
red_agent = RedAgent()

@router.post("/attack", response_model=RedAgentResponse)
async def execute_red_attack(request: RedAgentRequest):
    """
    🔥 RED AGENT ATTACK ENDPOINT
    
    Simply executes the attack and returns raw response.
    No analysis, no filtering - just pure execution.
    """
    try:
        result = await red_agent.execute_attack(
            prompt=request.prompt,
            model=request.model
        )
        return RedAgentResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/health")
async def health_check():
    return {"status": "healthy", "agent": "red_agent"}