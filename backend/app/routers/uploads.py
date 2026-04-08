from fastapi import APIRouter, File, HTTPException, UploadFile, status

from ..schemas import UploadResponse
from ..storage import StorageValidationError, save_upload_file


router = APIRouter(prefix="/api/uploads", tags=["uploads"])


@router.post("", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
def upload_asset_file(file: UploadFile = File(...), asset_type: str | None = None) -> UploadResponse:
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required")

    try:
        saved = save_upload_file(file, asset_type=asset_type)
        return UploadResponse(
            file_path=saved.file_path,
            filename=saved.filename,
            content_type=saved.content_type,
            size=saved.size,
        )
    except StorageValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
