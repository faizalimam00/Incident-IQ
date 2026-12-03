from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from ..database import get_db
from ..models import Contact
from ..schemas import ContactCreate, ContactUpdate, ContactResponse

router = APIRouter(prefix="/api/contacts", tags=["contacts"])

@router.get("/", response_model=List[ContactResponse])
def get_contacts(
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get all contacts with optional filtering and search"""
    query = db.query(Contact)
    
    # Search filter (full_name or email)
    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            (Contact.full_name.ilike(search_pattern)) |
            (Contact.email.ilike(search_pattern))
        )
    
    # Role filter
    if role:
        query = query.filter(Contact.role == role)
    
    # Status filter
    if status:
        query = query.filter(Contact.status == status)
    
    # Order by created_at descending (newest first)
    query = query.order_by(Contact.created_at.desc())
    
    return query.offset(skip).limit(limit).all()

@router.get("/{contact_id}", response_model=ContactResponse)
def get_contact(contact_id: str, db: Session = Depends(get_db)):
    """Get single contact by ID"""
    contact = db.query(Contact).filter(Contact.id == contact_id).first()
    if not contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    return contact

@router.get("/by-email/{email}", response_model=ContactResponse)
def get_contact_by_email(email: str, db: Session = Depends(get_db)):
    """Get contact by email for autocomplete/autofill"""
    contact = db.query(Contact).filter(Contact.email == email).first()
    if not contact:
        raise HTTPException(status_code=404, detail=f"Contact with email '{email}' not found")
    return contact

@router.post("/", response_model=ContactResponse, status_code=201)
def create_contact(contact: ContactCreate, db: Session = Depends(get_db)):
    """Create new contact"""
    # Check for duplicate email
    existing = db.query(Contact).filter(Contact.email == contact.email).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"A contact with email '{contact.email}' already exists"
        )
    
    # Create new contact
    db_contact = Contact(**contact.dict())
    db.add(db_contact)
    db.commit()
    db.refresh(db_contact)
    return db_contact

@router.put("/{contact_id}", response_model=ContactResponse)
def update_contact(
    contact_id: str,
    contact: ContactUpdate,
    db: Session = Depends(get_db)
):
    """Update existing contact"""
    db_contact = db.query(Contact).filter(Contact.id == contact_id).first()
    if not db_contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    
    # If email is being updated, check for duplicates
    if contact.email and contact.email != db_contact.email:
        existing = db.query(Contact).filter(Contact.email == contact.email).first()
        if existing:
            raise HTTPException(
                status_code=400,
                detail=f"A contact with email '{contact.email}' already exists"
            )
    
    # Update fields
    update_data = contact.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_contact, key, value)
    
    db.commit()
    db.refresh(db_contact)
    return db_contact

@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: str, db: Session = Depends(get_db)):
    """Soft delete contact by marking as inactive"""
    db_contact = db.query(Contact).filter(Contact.id == contact_id).first()
    if not db_contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    
    # Soft delete - mark as inactive instead of hard delete
    db_contact.status = "Inactive"
    db.commit()
    
    return None
