import { useState, useEffect } from "react";
import axios from "axios";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";
import { Download, LogOut, Trash2, Edit3, Wallet } from "lucide-react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "https://expense-intelligence-vvkh.onrender.com";

const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [userName, setUserName] = useState(localStorage.getItem("userName") || "");
  const [isRegister, setIsRegister] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [transactions, setTransactions] = useState([]);
  const [budgetLimit, setBudgetLimit] = useState(0);
  const [newBudget, setNewBudget] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("expense");
  const [category, setCategory] = useState("Food");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

  const fetchData = async () => {
    if (!token) return;
    try {
      const [txRes, budgetRes] = await Promise.all([
        axios.get(`${API_URL}/transactions?month=${selectedMonth}`, authHeaders),
        axios.get(`${API_URL}/budget/${selectedMonth}`, authHeaders),
      ]);
      setTransactions(txRes.data);
      setBudgetLimit(budgetRes.data.limit_amount);
    } catch (err) {
      if (err.response?.status === 401) handleLogout();
    }
  };

  useEffect(() => {
    fetchData();
  }, [token, selectedMonth]);

  const handleAuth = async (e) => {
    e.preventDefault();
    try {
      if (isRegister) {
        await axios.post(`${API_URL}/register`, { name, email, password });
        alert("Registration successful! Please login.");
        setIsRegister(false);
      } else {
        const res = await axios.post(`${API_URL}/login`, { email, password });
        localStorage.setItem("token", res.data.access_token);
        localStorage.setItem("userName", res.data.name);
        setToken(res.data.access_token);
        setUserName(res.data.name);
      }
    } catch (err) {
      alert(err.response?.data?.detail || "Authentication failed");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userName");
    setToken("");
    setUserName("");
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    const payload = { title, amount: parseFloat(amount), type, category, date };
    try {
      if (editingId) {
        await axios.put(`${API_URL}/transactions/${editingId}`, payload, authHeaders);
        setEditingId(null);
      } else {
        await axios.post(`${API_URL}/transactions`, payload, authHeaders);
      }
      setTitle("");
      setAmount("");
      fetchData();
    } catch (err) {
      alert("Error saving transaction");
    }
  };

  const handleEdit = (tx) => {
    setEditingId(tx.id);
    setTitle(tx.title);
    setAmount(tx.amount);
    setType(tx.type);
    setCategory(tx.category);
    setDate(tx.date);
  };

  const handleDelete = async (id) => {
    await axios.delete(`${API_URL}/transactions/${id}`, authHeaders);
    fetchData();
  };

  const handleSetBudget = async (e) => {
    e.preventDefault();
    await axios.post(
      `${API_URL}/budget`,
      { month: selectedMonth, limit_amount: parseFloat(newBudget) },
      authHeaders
    );
    setNewBudget("");
    fetchData();
  };

  const handleExportCSV = async () => {
    const res = await axios.get(`${API_URL}/export/csv`, {
      ...authHeaders,
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `financial_report_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
  };

  if (!token) {
    return (
      <div className="auth-container">
        <h2>{isRegister ? "Create Finance Account" : "Expense Intelligence Login"}</h2>
        <form onSubmit={handleAuth}>
          {isRegister && (
            <div className="form-group">
              <label>Full Name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="form-group">
            <label>Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn" type="submit">
            {isRegister ? "Register" : "Login"}
          </button>
        </form>
        <p style={{ textAlign: "center", marginTop: "14px", fontSize: "14px" }}>
          {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
          <span
            style={{ color: "#2563eb", cursor: "pointer", fontWeight: "600" }}
            onClick={() => setIsRegister(!isRegister)}
          >
            {isRegister ? "Login" : "Register"}
          </span>
        </p>
      </div>
    );
  }

  const totalIncome = transactions.filter((t) => t.type === "income").reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === "expense").reduce((acc, t) => acc + t.amount, 0);
  const balance = totalIncome - totalExpense;
  const remainingBudget = budgetLimit - totalExpense;

  const categoryMap = {};
  transactions
    .filter((t) => t.type === "expense")
    .forEach((t) => {
      categoryMap[t.category] = (categoryMap[t.category] || 0) + t.amount;
    });
  const pieData = Object.keys(categoryMap).map((key) => ({ name: key, value: categoryMap[key] }));
  const barData = [{ name: "Summary", Income: totalIncome, Expense: totalExpense, Budget: budgetLimit }];

  return (
    <div>
      <nav className="navbar">
        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "18px", fontWeight: "bold" }}>
          <Wallet size={24} /> Expense Intelligence
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <span>Hi, {userName}</span>
          <button className="btn-outline" style={{ color: "white", borderColor: "white" }} onClick={handleLogout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </nav>

      <div className="dashboard">
        <div className="controls-bar">
          <div>
            <label style={{ fontWeight: "600", marginRight: "8px" }}>Select Month:</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </div>

          <form onSubmit={handleSetBudget} style={{ display: "flex", gap: "8px" }}>
            <input
              type="number"
              placeholder="Set Monthly Budget (₹)"
              value={newBudget}
              onChange={(e) => setNewBudget(e.target.value)}
              required
              style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
            <button className="btn" style={{ marginTop: 0, width: "auto", padding: "8px 14px" }} type="submit">
              Save Budget
            </button>
          </form>

          <button className="btn-outline" onClick={handleExportCSV}>
            <Download size={16} /> Export CSV Report
          </button>
        </div>

        <div className="cards-grid">
          <div className="card">
            <h4>Total Income</h4>
            <div className="amount" style={{ color: "#16a34a" }}>₹{totalIncome.toLocaleString()}</div>
          </div>
          <div className="card">
            <h4>Total Expense</h4>
            <div className="amount" style={{ color: "#dc2626" }}>₹{totalExpense.toLocaleString()}</div>
          </div>
          <div className="card">
            <h4>Net Balance</h4>
            <div className="amount" style={{ color: "#2563eb" }}>₹{balance.toLocaleString()}</div>
          </div>
          <div className="card">
            <h4>Monthly Budget ({budgetLimit > 0 ? `₹${budgetLimit}` : "Not Set"})</h4>
            <div className="amount" style={{ color: remainingBudget < 0 ? "#dc2626" : "#0f172a" }}>
              {budgetLimit > 0 ? `₹${remainingBudget.toLocaleString()} left` : "—"}
            </div>
          </div>
        </div>

        <div className="main-grid">
          <div className="card">
            <h3 style={{ marginBottom: "16px" }}>{editingId ? "Edit Transaction" : "Add Transaction"}</h3>
            <form onSubmit={handleSaveTransaction}>
              <div className="form-group">
                <label>Title</label>
                <input
                  type="text"
                  placeholder="e.g., Grocery, Salary, Rent"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Amount (₹)</label>
                <input type="number" required value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>

              <div className="form-group">
                <label>Type</label>
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>

              <div className="form-group">
                <label>Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="Food">Food</option>
                  <option value="Rent">Rent</option>
                  <option value="Travel">Travel</option>
                  <option value="Shopping">Shopping</option>
                  <option value="Bills">Bills</option>
                  <option value="Salary">Salary</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="form-group">
                <label>Date</label>
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </div>

              <button className="btn" type="submit">
                {editingId ? "Update Transaction" : "Add Transaction"}
              </button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: "16px" }}>Expense Breakdown & Budget Comparison</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", height: "300px" }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {pieData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>

              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Income" fill="#16a34a" />
                  <Bar dataKey="Expense" fill="#dc2626" />
                  <Bar dataKey="Budget" fill="#2563eb" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: "12px" }}>Recent Transactions</h3>
          <table className="tx-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Category</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.date}</td>
                  <td>{tx.title}</td>
                  <td>{tx.category}</td>
                  <td>
                    <span className={tx.type === "income" ? "badge-income" : "badge-expense"}>
                      {tx.type.toUpperCase()}
                    </span>
                  </td>
                  <td>₹{tx.amount.toLocaleString()}</td>
                  <td style={{ display: "flex", gap: "8px" }}>
                    <button className="btn-outline" style={{ padding: "4px 8px" }} onClick={() => handleEdit(tx)}>
                      <Edit3 size={14} />
                    </button>
                    <button className="btn-danger" onClick={() => handleDelete(tx.id)}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
