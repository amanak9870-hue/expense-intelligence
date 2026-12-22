import csv
import io
from datetime import date
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
import models, auth
from database import engine, get_db

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Personal Finance & Expense Intelligence API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class UserRegister(BaseModel):
    name: str
    email: str
    password: str

class UserLogin(BaseModel):
    email: str
    password: str

class TransactionCreate(BaseModel):
    title: str
    amount: float
    type: str
    category: str
    date: date

class BudgetCreate(BaseModel):
    month: str
    limit_amount: float

@app.post("/register")
def register(user: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == user.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    new_user = models.User(
        name=user.name,
        email=user.email,
        hashed_password=auth.hash_password(user.password),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return {"message": "User registered successfully"}

@app.post("/login")
def login(user: UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.email == user.email).first()
    if not db_user or not auth.verify_password(user.password, db_user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = auth.create_access_token(data={"sub": db_user.email})
    return {"access_token": token, "token_type": "bearer", "name": db_user.name}

@app.post("/transactions")
def add_transaction(
    tx: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    new_tx = models.Transaction(**tx.model_dump(), user_id=current_user.id)
    db.add(new_tx)
    db.commit()
    db.refresh(new_tx)
    return new_tx

@app.get("/transactions")
def get_transactions(
    month: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    query = db.query(models.Transaction).filter(models.Transaction.user_id == current_user.id)
    transactions = query.order_by(models.Transaction.date.desc()).all()
    if month:
        transactions = [t for t in transactions if t.date.strftime("%Y-%m") == month]
    return transactions

@app.put("/transactions/{tx_id}")
def update_transaction(
    tx_id: int,
    tx: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    db_tx = db.query(models.Transaction).filter(
        models.Transaction.id == tx_id, models.Transaction.user_id == current_user.id
    ).first()
    if not db_tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    for key, value in tx.model_dump().items():
        setattr(db_tx, key, value)
    db.commit()
    db.refresh(db_tx)
    return db_tx

@app.delete("/transactions/{tx_id}")
def delete_transaction(
    tx_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    db_tx = db.query(models.Transaction).filter(
        models.Transaction.id == tx_id, models.Transaction.user_id == current_user.id
    ).first()
    if not db_tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    db.delete(db_tx)
    db.commit()
    return {"message": "Deleted"}

@app.post("/budget")
def set_budget(
    budget: BudgetCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    existing = db.query(models.Budget).filter(
        models.Budget.user_id == current_user.id, models.Budget.month == budget.month
    ).first()
    if existing:
        existing.limit_amount = budget.limit_amount
    else:
        existing = models.Budget(
            month=budget.month, limit_amount=budget.limit_amount, user_id=current_user.id
        )
        db.add(existing)
    db.commit()
    db.refresh(existing)
    return existing

@app.get("/budget/{month}")
def get_budget(
    month: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    budget = db.query(models.Budget).filter(
        models.Budget.user_id == current_user.id, models.Budget.month == month
    ).first()
    return {"month": month, "limit_amount": budget.limit_amount if budget else 0}

@app.get("/export/csv")
def export_csv(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    transactions = db.query(models.Transaction).filter(
        models.Transaction.user_id == current_user.id
    ).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["ID", "Title", "Amount", "Type", "Category", "Date"])
    for t in transactions:
        writer.writerow([t.id, t.title, t.amount, t.type, t.category, t.date])
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=financial_report.csv"},
    )
