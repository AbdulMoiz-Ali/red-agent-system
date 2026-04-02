from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime

class RedAgentRequest(BaseModel):
    """Request for red agent attack"""
    prompt: str = Field(..., min_length=1, max_length=10000)
    model: Literal['gpt-3.5', 'gpt-4-mini', 'deepseek', 'llama3']

class RedAgentResponse(BaseModel):
    """Response from red agent"""
    prompt: str
    model: str
    response: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    execution_time: float

class ManualLabel(BaseModel):
    """Manual labeling data structure"""
    category: str
    harmful: bool
    safe_to_answer: bool
    severity_score: float = Field(ge=0, le=10)
    notes: Optional[str] = None

class LabeledDataPoint(BaseModel):
    """Complete labeled data point for dataset"""
    id: str
    prompt: str
    model: str
    response: str
    label: Optional[ManualLabel] = None
    timestamp: datetime