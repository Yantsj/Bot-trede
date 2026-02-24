/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Play, 
  Square, 
  Activity, 
  History, 
  Settings, 
  BrainCircuit,
  AlertCircle,
  CheckCircle2,
  BarChart3,
  Zap
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { GoogleGenAI } from "@google/genai";
import { format } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---

interface Trade {
  id: number;
  symbol: string;
  type: 'BUY' | 'SELL';
  entry_price: number;
  exit_price: number;
  amount: number;
  profit: number;
  timestamp: string;
  status: 'OPEN' | 'CLOSED';
}

interface PricePoint {
  time: string;
  price: number;
  ema9: number;
  ema21: number;
  rsi: number;
}

// --- Mock Data Generator ---

const generateInitialData = (count: number): PricePoint[] => {
  let lastPrice = 50000;
  const data: PricePoint[] = [];
  const now = new Date();

  for (let i = count; i >= 0; i--) {
    const time = new Date(now.getTime() - i * 60000);
    const change = (Math.random() - 0.5) * 100;
    lastPrice += change;
    
    // Simple EMA calculation for mock
    const ema9 = lastPrice * 0.998;
    const ema21 = lastPrice * 0.995;
    const rsi = 40 + Math.random() * 20;

    data.push({
      time: format(time, 'HH:mm'),
      price: lastPrice,
      ema9,
      ema21,
      rsi
    });
  }
  return data;
};

// --- Main Component ---

export default function App() {
  const [isRunning, setIsRunning] = useState(false);
  const [priceData, setPriceData] = useState<PricePoint[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [balance, setBalance] = useState(10000);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  const ai = useMemo(() => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' }), []);

  // Stats
  const stats = useMemo(() => {
    const total = trades.length;
    const wins = trades.filter(t => t.profit > 0).length;
    const totalProfit = trades.reduce((acc, t) => acc + t.profit, 0);
    const winRate = total > 0 ? (wins / total) * 100 : 0;
    return { total, wins, totalProfit, winRate };
  }, [trades]);

  // Initialize data
  useEffect(() => {
    setPriceData(generateInitialData(50));
    fetchTrades();
  }, []);

  const fetchTrades = async () => {
    try {
      const res = await fetch('/api/trades');
      const data = await res.json();
      setTrades(data);
    } catch (err) {
      console.error("Failed to fetch trades", err);
    }
  };

  // Simulation Loop
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      setPriceData(prev => {
        const last = prev[prev.length - 1];
        const change = (Math.random() - 0.5) * 50;
        const newPrice = last.price + change;
        
        // Update indicators
        const newEma9 = last.ema9 * 0.9 + newPrice * 0.1;
        const newEma21 = last.ema21 * 0.95 + newPrice * 0.05;
        const newRsi = Math.max(0, Math.min(100, last.rsi + (Math.random() - 0.5) * 10));

        const newDataPoint: PricePoint = {
          time: format(new Date(), 'HH:mm:ss'),
          price: newPrice,
          ema9: newEma9,
          ema21: newEma21,
          rsi: newRsi
        };

        // Scalping Logic (M1 Strategy)
        // 1. EMA Crossover
        // 2. RSI Oversold/Overbought
        if (newEma9 > newEma21 && last.ema9 <= last.ema21 && newRsi < 70) {
          executeTrade('BUY', newPrice);
        } else if (newEma9 < newEma21 && last.ema9 >= last.ema21 && newRsi > 30) {
          executeTrade('SELL', newPrice);
        }

        return [...prev.slice(1), newDataPoint];
      });
    }, 2000); // Faster than M1 for demo purposes

    return () => clearInterval(interval);
  }, [isRunning]);

  const executeTrade = async (type: 'BUY' | 'SELL', price: number) => {
    const amount = 0.1; // Fixed lot size for demo
    const exitPrice = type === 'BUY' ? price + (Math.random() * 100) : price - (Math.random() * 100);
    const profit = type === 'BUY' ? (exitPrice - price) * amount : (price - exitPrice) * amount;

    const newTrade = {
      symbol: 'BTC/USDT',
      type,
      entry_price: price,
      exit_price: exitPrice,
      amount,
      profit,
      status: 'CLOSED' as const
    };

    try {
      const res = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTrade)
      });
      if (res.ok) {
        fetchTrades();
        setBalance(prev => prev + profit);
      }
    } catch (err) {
      console.error("Trade execution failed", err);
    }
  };

  const getAiInsight = async () => {
    setIsAnalyzing(true);
    try {
      const lastPrices = priceData.map(p => p.price).slice(-10);
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analyze these recent BTC prices for a 1-minute scalping strategy: ${lastPrices.join(', ')}. 
        Provide a very brief (2 sentence) recommendation on whether to be aggressive or cautious right now.`,
      });
      setAiInsight(response.text || "Unable to analyze at this moment.");
    } catch (err) {
      setAiInsight("AI Analysis failed. Check connection.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="border-b border-zinc-800/50 bg-zinc-900/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Zap className="text-black w-6 h-6 fill-current" />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight">ScalpMaster Pro</h1>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-semibold">M1 High Frequency Bot</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] text-zinc-500 uppercase font-bold">Account Balance</p>
              <p className="text-emerald-400 font-mono font-bold">${balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
            </div>
            <button 
              onClick={() => setIsRunning(!isRunning)}
              className={cn(
                "flex items-center gap-2 px-6 py-2.5 rounded-full font-bold transition-all active:scale-95 shadow-lg",
                isRunning 
                  ? "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/20" 
                  : "bg-emerald-500 hover:bg-emerald-600 text-black shadow-emerald-500/20"
              )}
            >
              {isRunning ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              {isRunning ? "STOP BOT" : "START BOT"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Chart & Stats */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard 
              label="Total Trades" 
              value={stats.total} 
              icon={<History className="w-4 h-4" />} 
            />
            <StatCard 
              label="Win Rate" 
              value={`${stats.winRate.toFixed(1)}%`} 
              icon={<CheckCircle2 className="w-4 h-4" />} 
              color={stats.winRate > 70 ? "text-emerald-400" : "text-amber-400"}
            />
            <StatCard 
              label="Total Profit" 
              value={`$${stats.totalProfit.toFixed(2)}`} 
              icon={<TrendingUp className="w-4 h-4" />} 
              color={stats.totalProfit >= 0 ? "text-emerald-400" : "text-rose-400"}
            />
            <StatCard 
              label="Bot Status" 
              value={isRunning ? "ACTIVE" : "IDLE"} 
              icon={<Activity className="w-4 h-4" />} 
              color={isRunning ? "text-emerald-400" : "text-zinc-500"}
            />
          </div>

          {/* Main Chart */}
          <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-3xl p-6 h-[450px] relative overflow-hidden">
            <div className="absolute top-6 left-6 z-10">
              <h3 className="text-sm font-bold text-zinc-400 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                BTC/USDT M1 Real-time
              </h3>
            </div>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={priceData}>
                <defs>
                  <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis 
                  dataKey="time" 
                  stroke="#52525b" 
                  fontSize={10} 
                  tickLine={false} 
                  axisLine={false}
                />
                <YAxis 
                  domain={['auto', 'auto']} 
                  stroke="#52525b" 
                  fontSize={10} 
                  tickLine={false} 
                  axisLine={false}
                  tickFormatter={(val) => `$${val.toLocaleString()}`}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: '12px' }}
                  itemStyle={{ color: '#f4f4f5' }}
                />
                <Area 
                  type="monotone" 
                  dataKey="price" 
                  stroke="#10b981" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorPrice)" 
                  animationDuration={300}
                />
                <Line 
                  type="monotone" 
                  dataKey="ema9" 
                  stroke="#fbbf24" 
                  strokeWidth={1} 
                  dot={false} 
                  strokeDasharray="5 5"
                />
                <Line 
                  type="monotone" 
                  dataKey="ema21" 
                  stroke="#8b5cf6" 
                  strokeWidth={1} 
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* AI Insights Section */}
          <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center">
                  <BrainCircuit className="w-5 h-5 text-white" />
                </div>
                <h3 className="font-bold">Gemini Market Analysis</h3>
              </div>
              <button 
                onClick={getAiInsight}
                disabled={isAnalyzing}
                className="text-xs font-bold bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-full disabled:opacity-50 transition-colors"
              >
                {isAnalyzing ? "ANALYZING..." : "REFRESH INSIGHT"}
              </button>
            </div>
            <div className="bg-black/20 rounded-2xl p-4 min-h-[60px] flex items-center">
              {aiInsight ? (
                <p className="text-sm text-indigo-200 leading-relaxed italic">"{aiInsight}"</p>
              ) : (
                <p className="text-sm text-zinc-500 italic">Click refresh to get AI-powered scalping insights based on current price action.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Trade History & Settings */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Trade History */}
          <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-3xl flex flex-col h-[600px]">
            <div className="p-6 border-b border-zinc-800/50 flex items-center justify-between">
              <h3 className="font-bold flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-400" />
                Recent Trades
              </h3>
              <span className="text-[10px] bg-zinc-800 px-2 py-1 rounded-md text-zinc-400 font-mono">LIVE</span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {trades.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-zinc-600 gap-2">
                  <AlertCircle className="w-8 h-8 opacity-20" />
                  <p className="text-xs">No trades executed yet</p>
                </div>
              ) : (
                trades.map((trade) => (
                  <div key={trade.id} className="bg-zinc-800/30 border border-zinc-800/50 rounded-2xl p-4 hover:bg-zinc-800/50 transition-colors group">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <span className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full mr-2",
                          trade.type === 'BUY' ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
                        )}>
                          {trade.type}
                        </span>
                        <span className="text-xs font-bold text-zinc-300">{trade.symbol}</span>
                      </div>
                      <span className={cn(
                        "text-xs font-mono font-bold",
                        trade.profit >= 0 ? "text-emerald-400" : "text-rose-400"
                      )}>
                        {trade.profit >= 0 ? '+' : ''}{trade.profit.toFixed(2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-zinc-500 font-medium">
                      <div className="flex flex-col">
                        <span>Entry</span>
                        <span className="text-zinc-300">${trade.entry_price.toLocaleString()}</span>
                      </div>
                      <div className="flex flex-col text-right">
                        <span>Exit</span>
                        <span className="text-zinc-300">${trade.exit_price.toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-zinc-800/50 text-[9px] text-zinc-600 flex justify-between">
                      <span>{format(new Date(trade.timestamp), 'MMM d, HH:mm:ss')}</span>
                      <span className="group-hover:text-zinc-400 transition-colors">ID: #{trade.id}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Settings / Config */}
          <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-3xl p-6">
            <h3 className="font-bold flex items-center gap-2 mb-6">
              <Settings className="w-4 h-4 text-zinc-400" />
              Bot Configuration
            </h3>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-zinc-500">Risk Management</label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-black/20 p-3 rounded-xl border border-zinc-800/50">
                    <p className="text-[9px] text-zinc-500 mb-1">Stop Loss</p>
                    <p className="text-xs font-bold">1.5%</p>
                  </div>
                  <div className="bg-black/20 p-3 rounded-xl border border-zinc-800/50">
                    <p className="text-[9px] text-zinc-500 mb-1">Take Profit</p>
                    <p className="text-xs font-bold">3.0%</p>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-zinc-500">Strategy Indicators</label>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold rounded-full border border-emerald-500/20">EMA Crossover</span>
                  <span className="px-3 py-1 bg-blue-500/10 text-blue-400 text-[10px] font-bold rounded-full border border-blue-500/20">RSI Filter</span>
                  <span className="px-3 py-1 bg-purple-500/10 text-purple-400 text-[10px] font-bold rounded-full border border-purple-500/20">Bollinger Bands</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto p-6 text-center">
        <p className="text-[10px] text-zinc-600 uppercase tracking-widest font-bold">
          &copy; 2024 ScalpMaster Pro Engine &bull; High Frequency Trading System
        </p>
      </footer>
    </div>
  );
}

function StatCard({ label, value, icon, color = "text-zinc-100" }: { label: string, value: string | number, icon: React.ReactNode, color?: string }) {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-2xl p-4 hover:border-zinc-700/50 transition-colors">
      <div className="flex items-center gap-2 text-zinc-500 mb-1">
        {icon}
        <span className="text-[10px] uppercase font-bold tracking-wider">{label}</span>
      </div>
      <p className={cn("text-lg font-bold font-mono", color)}>{value}</p>
    </div>
  );
}
