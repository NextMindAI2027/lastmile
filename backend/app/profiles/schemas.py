from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ProfilePermissionRead(BaseModel):
    permission_code: str
    description: str

    model_config = ConfigDict(from_attributes=True)


class ProfileRead(BaseModel):
    code: str
    database_role: str
    display_name: str
    description: str
    is_active: bool
    created_at: datetime
    permissions: list[ProfilePermissionRead]

    model_config = ConfigDict(from_attributes=True)
