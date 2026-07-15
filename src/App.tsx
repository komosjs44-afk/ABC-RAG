import { useState, useEffect, useRef } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  BookOpen,
  MessageSquare,
  BarChart3,
  Search,
  SlidersHorizontal,
  ChevronRight,
  TrendingUp,
  Star,
  Award,
  DollarSign,
  Send,
  RefreshCw,
  X,
  Sparkles,
  Layers,
  Check,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Book {
  rank: number;
  title: string;
  author: string;
  publisher: string;
  publishDate: string;
  discountPrice: number;
  price: number;
  salesIndex: number;
  rating: number;
  reviews: number;
}

interface DashboardStats {
  summary: {
    totalBooks: number;
    avgDiscountPrice: number;
    avgRating: number;
    totalSalesIndex: number;
  };
  publishers: { name: string; value: number }[];
  ratingDistribution: { name: string; count: number }[];
  priceDistribution: { name: string; count: number }[];
  topSales: { title: string; fullTitle: string; salesIndex: number; publisher: string; rating: number }[];
  topReviews: { title: string; fullTitle: string; reviews: number; publisher: string; rating: number }[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  retrievedBooks?: Book[];
  timestamp: Date;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "explorer" | "chatbot">("dashboard");
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 탐색기 상태
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPublisher, setSelectedPublisher] = useState("all");
  const [sortBy, setSortBy] = useState<"rank" | "rating" | "salesIndex" | "reviews" | "discount">("rank");
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);

  // 챗봇 상태
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `안녕하세요! 도서 추천 AI 비서 **'북메이트(BookMate)'**입니다. 📚✨

이 대시보드에 담긴 고품질 도서 데이터(AI, 바이브 코딩, 엑셀, 영상 편집, 노션 에듀테크 등 다양한 분야의 종합 랭킹 도서)를 기반으로 사용자의 관심사와 목적에 딱 맞는 도서를 추천해 드립니다.

다음과 같은 질문들을 해보세요!
- *"초보자를 위한 실전 파이썬 코딩 입문서 추천해줘"*
- *"선생님들을 위한 에듀테크와 AI 수업 활용 책이 있을까?"*
- *"클로드와 챗GPT를 활용해 직장 업무 자동화하는 비법 책 알려줘"*
- *"취미 그림이나 인스타툰으로 돈 벌 수 있는 책 알려줘"`,
      timestamp: new Date(),
    },
  ]);
  const [userInput, setUserInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 차트 색상 프리셋 (임머시브 UI 네온 테마)
  const COLORS = ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#64748b"];

  // 데이터 로드
  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const [booksRes, statsRes] = await Promise.all([
          fetch("/api/books"),
          fetch("/api/dashboard/stats"),
        ]);

        if (!booksRes.ok || !statsRes.ok) {
          throw new Error("도서 데이터를 불러오는 데 실패했습니다.");
        }

        const booksData = await booksRes.json();
        const statsData = await statsRes.json();

        setBooks(booksData.books);
        setStats(statsData);
      } catch (err: any) {
        setError(err.message || "서버 통신 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // 챗봇 스크롤 자동 이동
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, chatLoading]);

  // 도서 탐색기 필터링 및 정렬
  const filteredBooks = books
    .filter((book) => {
      const matchesSearch =
        book.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        book.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
        book.publisher.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesPublisher =
        selectedPublisher === "all" || book.publisher === selectedPublisher;

      return matchesSearch && matchesPublisher;
    })
    .sort((a, b) => {
      if (sortBy === "rank") return a.rank - b.rank;
      if (sortBy === "rating") return b.rating - a.rating;
      if (sortBy === "salesIndex") return b.salesIndex - a.salesIndex;
      if (sortBy === "reviews") return b.reviews - a.reviews;
      if (sortBy === "discount") {
        const discountA = ((a.price - a.discountPrice) / a.price) * 100;
        const discountB = ((b.price - b.discountPrice) / b.price) * 100;
        return discountB - discountA;
      }
      return 0;
    });

  // 모든 출판사 리스트 추출
  const publishersList = Array.from(new Set(books.map((b) => b.publisher)));

  // 챗봇 전송 핸들러
  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || userInput;
    if (!text.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: text,
      timestamp: new Date(),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setUserInput("");
    setChatLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...chatMessages, userMsg].map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!response.ok) {
        throw new Error("추천 응답을 받아오지 못했습니다.");
      }

      const data = await response.json();

      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.content,
        retrievedBooks: data.retrievedBooks,
        timestamp: new Date(),
      };

      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: `⚠️ 오류가 발생했습니다: ${err.message || "서버와 통신할 수 없습니다."}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // 추천 칩 리스트
  const recommendationChips = [
    "초보 파이썬 코딩 책 추천",
    "교사를 위한 에듀테크 & AI 수업 가이드",
    "클로드로 엑셀과 파워포인트 자동화하기",
    "취미 그림이나 쇼츠/릴스 영상 수익화 비법",
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#050508] font-sans">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full mb-4 shadow-[0_0_15px_rgba(99,102,241,0.5)]"
        />
        <p className="text-zinc-400 font-medium animate-pulse">종합 도서 데이터베이스 및 통계 대시보드를 로딩 중입니다...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#050508] font-sans p-6 text-center">
        <div className="w-16 h-16 bg-red-950/50 text-red-400 rounded-full flex items-center justify-center mb-4 border border-red-500/30">
          <X className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">데이터 로드 에러</h2>
        <p className="text-zinc-400 mb-4 max-w-md">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition shadow-[0_0_15px_rgba(99,102,241,0.4)]"
        >
          <RefreshCw className="w-4 h-4" /> 새로고침
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050508] text-[#e0e0e0] font-sans flex flex-col bg-gradient-to-br from-[#050508] via-[#0a0a14] to-[#050508]">
      {/* 글로벌 상단 헤더 */}
      <header className="sticky top-0 z-40 bg-[#050508]/80 border-b border-white/10 shadow-lg backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.6)]">
              <BookOpen className="w-5.5 h-5.5" />
            </div>
            <div>
              <h1 className="font-bold text-white tracking-tight leading-none text-base sm:text-lg flex items-center gap-1.5">
                도서 종합 대시보드 <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-semibold uppercase">RAG AI</span>
              </h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-indigo-400 mt-1 hidden sm:block">Knowledge Core v2.4 • {books.length} Books</p>
            </div>
          </div>

          {/* 탭 네비게이션 */}
          <nav className="flex bg-white/5 p-1 rounded-xl border border-white/5">
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                activeTab === "dashboard"
                  ? "bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>종합 통계</span>
            </button>
            <button
              onClick={() => setActiveTab("explorer")}
              className={`flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                activeTab === "explorer"
                  ? "bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>도서 탐색기</span>
            </button>
            <button
              onClick={() => setActiveTab("chatbot")}
              className={`flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                activeTab === "chatbot"
                  ? "bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>AI 추천 챗봇</span>
            </button>
          </nav>
        </div>
      </header>

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <AnimatePresence mode="wait">
          {/* TAB 1: 종합 통계 대시보드 */}
          {activeTab === "dashboard" && stats && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6 sm:space-y-8"
            >
              {/* 상단 요약 카드 그리드 */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                <div className="bg-[#0a0a0f] p-5 rounded-2xl border border-white/5 shadow-2xl flex items-center justify-between">
                  <div>
                    <p className="text-xs sm:text-sm font-medium text-zinc-400">총 등록 도서</p>
                    <p className="text-2xl sm:text-3xl font-light text-white mt-1">{stats.summary.totalBooks} <span className="text-sm font-normal text-zinc-500">권</span></p>
                  </div>
                  <div className="w-12 h-12 bg-indigo-500/10 rounded-xl flex items-center justify-center text-indigo-400 border border-indigo-500/20 shadow-[0_0_10px_rgba(99,102,241,0.2)]">
                    <BookOpen className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-[#0a0a0f] p-5 rounded-2xl border border-white/5 shadow-2xl flex items-center justify-between">
                  <div>
                    <p className="text-xs sm:text-sm font-medium text-zinc-400">평균 판매가</p>
                    <p className="text-2xl sm:text-3xl font-light text-white mt-1">{stats.summary.avgDiscountPrice.toLocaleString()} <span className="text-sm font-normal text-zinc-500">원</span></p>
                  </div>
                  <div className="w-12 h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-400 border border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.2)]">
                    <DollarSign className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-[#0a0a0f] p-5 rounded-2xl border border-white/5 shadow-2xl flex items-center justify-between">
                  <div>
                    <p className="text-xs sm:text-sm font-medium text-zinc-400">평균 평점</p>
                    <p className="text-2xl sm:text-3xl font-light text-white mt-1">{stats.summary.avgRating} <span className="text-sm font-normal text-zinc-500">/ 10</span></p>
                  </div>
                  <div className="w-12 h-12 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-400 border border-amber-500/20 shadow-[0_0_10px_rgba(245,158,11,0.2)]">
                    <Star className="w-6 h-6 fill-amber-400/20 text-amber-400" />
                  </div>
                </div>

                <div className="bg-[#0a0a0f] p-5 rounded-2xl border border-white/5 shadow-2xl flex items-center justify-between">
                  <div>
                    <p className="text-xs sm:text-sm font-medium text-zinc-400">총 누적 판매지수</p>
                    <p className="text-2xl sm:text-3xl font-light text-white mt-1">{stats.summary.totalSalesIndex.toLocaleString()}</p>
                  </div>
                  <div className="w-12 h-12 bg-cyan-500/10 rounded-xl flex items-center justify-center text-cyan-400 border border-cyan-500/20 shadow-[0_0_10px_rgba(6,182,212,0.2)]">
                    <TrendingUp className="w-6 h-6" />
                  </div>
                </div>
              </div>

              {/* 시각화 차트 그리드 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                {/* 1. 출판사 점유율 파이 차트 */}
                <div className="bg-[#0a0a0f] p-5 sm:p-6 rounded-2xl border border-white/5 shadow-2xl flex flex-col">
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <Award className="w-5 h-5 text-indigo-400" /> 주요 출판사 점유율
                  </h3>
                  <div className="h-64 sm:h-72 w-full flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.publishers}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {stats.publishers.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: "#0a0a0f", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} formatter={(value) => `${value}권`} />
                        <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ color: "#a1a1aa" }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. 평점대 분포 바 차트 */}
                <div className="bg-[#0a0a0f] p-5 sm:p-6 rounded-2xl border border-white/5 shadow-2xl flex flex-col">
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <Star className="w-5 h-5 text-indigo-400" /> 평점 구간 분포
                  </h3>
                  <div className="h-64 sm:h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.ratingDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="name" stroke="#52525b" fontSize={11} tickLine={false} />
                        <YAxis stroke="#52525b" fontSize={11} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#0a0a0f", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} formatter={(value) => `${value}권`} cursor={{ fill: "rgba(255,255,255,0.02)" }} />
                        <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={40} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 3. 가격대별 도서 수 바 차트 */}
                <div className="bg-[#0a0a0f] p-5 sm:p-6 rounded-2xl border border-white/5 shadow-2xl flex flex-col">
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <DollarSign className="w-5 h-5 text-indigo-400" /> 할인가격 구간 분포
                  </h3>
                  <div className="h-64 sm:h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.priceDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="name" stroke="#52525b" fontSize={10} tickLine={false} />
                        <YAxis stroke="#52525b" fontSize={11} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#0a0a0f", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} formatter={(value) => `${value}권`} cursor={{ fill: "rgba(255,255,255,0.02)" }} />
                        <Bar dataKey="count" fill="#06b6d4" radius={[4, 4, 0, 0]} barSize={35} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 4. 판매지수 Top 10 도서 */}
                <div className="bg-[#0a0a0f] p-5 sm:p-6 rounded-2xl border border-white/5 shadow-2xl flex flex-col">
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <TrendingUp className="w-5 h-5 text-indigo-400" /> 판매지수 TOP 10 베스트도서
                  </h3>
                  <div className="h-64 sm:h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.topSales} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(255,255,255,0.05)" />
                        <XAxis type="number" stroke="#52525b" fontSize={10} tickLine={false} />
                        <YAxis dataKey="title" type="category" stroke="#a1a1aa" fontSize={10} width={120} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#0a0a0f", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} formatter={(value) => `${value.toLocaleString()}`} />
                        <Bar dataKey="salesIndex" fill="#10b981" radius={[0, 4, 4, 0]} barSize={14} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* 랭킹 리스트뷰 (대형) */}
              <div className="bg-[#0a0a0f] rounded-2xl border border-white/5 shadow-2xl overflow-hidden">
                <div className="px-6 py-5 border-b border-white/5 flex items-center justify-between bg-white/[0.01]">
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Award className="w-5.5 h-5.5 text-indigo-400" /> 종합 판매 랭킹 TOP 15
                  </h3>
                  <button 
                    onClick={() => setActiveTab("explorer")}
                    className="text-xs sm:text-sm font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                  >
                    전체 도서 보기 <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="bg-white/[0.02] border-b border-white/5 text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                        <th className="py-4 px-6 text-center w-16">순위</th>
                        <th className="py-4 px-6">도서명</th>
                        <th className="py-4 px-6">저자</th>
                        <th className="py-4 px-6">출판사</th>
                        <th className="py-4 px-6 text-right">판매가</th>
                        <th className="py-4 px-6 text-center">평점</th>
                        <th className="py-4 px-6 text-right">판매지수</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-sm text-zinc-300">
                      {books.slice(0, 15).map((book, idx) => (
                        <tr 
                          key={book.rank} 
                          onClick={() => setSelectedBook(book)}
                          className="hover:bg-white/[0.02] cursor-pointer transition"
                        >
                          <td className="py-3.5 px-6 text-center">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                              idx === 0 ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" :
                              idx === 1 ? "bg-zinc-500/20 text-zinc-300 border border-zinc-500/30" :
                              idx === 2 ? "bg-orange-500/20 text-orange-300 border border-orange-500/30" : "text-zinc-500"
                            }`}>
                              {book.rank}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 font-semibold text-white max-w-sm truncate">
                            {book.title}
                          </td>
                          <td className="py-3.5 px-6 text-zinc-400 truncate max-w-xs">{book.author}</td>
                          <td className="py-3.5 px-6 text-zinc-400">{book.publisher}</td>
                          <td className="py-3.5 px-6 text-right font-mono font-medium text-white">
                            {book.discountPrice.toLocaleString()}원
                          </td>
                          <td className="py-3.5 px-6 text-center">
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-md text-xs">
                              ★ {book.rating}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 text-right font-mono text-zinc-400">{book.salesIndex.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: 도서 탐색기 (Book Explorer) */}
          {activeTab === "explorer" && (
            <motion.div
              key="explorer"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {/* 필터 및 검색 컨트롤 */}
              <div className="bg-[#0a0a0f] p-5 rounded-2xl border border-white/5 shadow-2xl space-y-4">
                <div className="flex flex-col md:flex-row gap-4">
                  {/* 검색어 입력 */}
                  <div className="flex-1 relative">
                    <Search className="absolute left-3.5 top-3.5 w-5 h-5 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="도서명, 저자, 출판사 키워드로 고속 검색..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-11 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-[#0a0a0f] transition"
                    />
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {/* 출판사 필터 */}
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-zinc-500" />
                      <select
                        value={selectedPublisher}
                        onChange={(e) => setSelectedPublisher(e.target.value)}
                        className="bg-white/5 border border-white/10 text-zinc-300 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-600 transition"
                      >
                        <option value="all">모든 출판사</option>
                        {publishersList.map((pub) => (
                          <option key={pub} value={pub} className="bg-[#050508]">
                            {pub}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 정렬 셀렉터 */}
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="bg-white/5 border border-white/10 text-zinc-300 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-600 transition"
                    >
                      <option value="rank" className="bg-[#050508]">종합 순위순</option>
                      <option value="salesIndex" className="bg-[#050508]">판매지수 높은순</option>
                      <option value="rating" className="bg-[#050508]">평점 높은순</option>
                      <option value="reviews" className="bg-[#050508]">리뷰 많은순</option>
                      <option value="discount" className="bg-[#050508]">할인율 큰순</option>
                    </select>
                  </div>
                </div>

                {/* 빠른 검색 요약 정보 */}
                <div className="text-xs text-zinc-500 flex items-center justify-between">
                  <p>필터링 결과: <span className="font-semibold text-indigo-400">{filteredBooks.length}</span> / {books.length} 권</p>
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery("")}
                      className="text-indigo-400 font-semibold hover:underline"
                    >
                      검색 초기화
                    </button>
                  )}
                </div>
              </div>

              {/* 도서 그리드 목록 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredBooks.map((book) => {
                  const discountPercent = Math.round(((book.price - book.discountPrice) / book.price) * 100);
                  
                  return (
                    <motion.div
                      layout
                      key={book.rank}
                      onClick={() => setSelectedBook(book)}
                      className="bg-[#0a0a0f] rounded-2xl border border-white/5 shadow-2xl overflow-hidden flex flex-col hover:shadow-[0_0_20px_rgba(99,102,241,0.15)] hover:border-indigo-500/20 cursor-pointer transition-all duration-300"
                    >
                      {/* 카드 목업형 도서 상단 비주얼 */}
                      <div className="h-32 bg-gradient-to-br from-indigo-500/10 to-cyan-500/10 p-4 flex items-end relative overflow-hidden">
                        <div className="absolute top-3 left-3 bg-white/10 backdrop-blur-md text-white border border-white/10 font-bold text-xs px-2.5 py-1 rounded-full shadow-xs">
                          순위 {book.rank}위
                        </div>
                        <div className="absolute top-3 right-3 bg-indigo-500 text-white font-mono text-xs px-2.5 py-1 rounded-full font-bold shadow-[0_0_10px_rgba(99,102,241,0.4)]">
                          ★ {book.rating}
                        </div>
                        <BookOpen className="w-14 h-14 text-indigo-400/5 absolute -right-2 -bottom-2 transform rotate-12" />
                        <div className="z-10">
                          <span className="text-[10px] font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-md uppercase tracking-wider">
                            {book.publisher}
                          </span>
                        </div>
                      </div>

                      {/* 도서 정보 하단 */}
                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-2">
                          <h4 className="font-bold text-white text-sm sm:text-base leading-snug line-clamp-2 hover:text-indigo-400 transition">
                            {book.title}
                          </h4>
                          <p className="text-xs text-zinc-500 line-clamp-1">저자: {book.author}</p>
                        </div>

                        <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                          <div className="space-y-0.5">
                            <span className="text-xs text-zinc-500 line-through font-mono">
                              {book.price.toLocaleString()}원
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-white font-mono">
                                {book.discountPrice.toLocaleString()}원
                              </span>
                              {discountPercent > 0 && (
                                <span className="text-xs font-bold text-rose-400">
                                  {discountPercent}% OFF
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-[10px] text-zinc-500 font-medium">판매지수</p>
                            <p className="text-xs font-bold text-zinc-300 font-mono mt-0.5">
                              {book.salesIndex.toLocaleString()}
                            </p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}

                {filteredBooks.length === 0 && (
                  <div className="col-span-full bg-[#0a0a0f] p-12 rounded-2xl border border-white/5 text-center space-y-4">
                    <p className="text-zinc-500 font-medium">검색 조건에 맞는 도서가 없습니다.</p>
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedPublisher("all");
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 transition"
                    >
                      모든 필터 리셋
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 3: RAG AI 추천 챗봇 (RAG Chatbot) */}
          {activeTab === "chatbot" && (
            <motion.div
              key="chatbot"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[calc(100vh-12.5rem)] min-h-[500px]"
            >
              {/* 왼쪽 정보 가이드 사이드바 */}
              <div className="hidden lg:flex lg:col-span-1 bg-[#0a0a0f] p-5 rounded-2xl border border-white/5 shadow-2xl flex-col justify-between">
                <div className="space-y-5">
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-full uppercase tracking-wider">
                      RAG AI 추천 엔진
                    </span>
                    <h3 className="text-base font-bold text-white mt-2">검색 증강 생성(RAG) 이란?</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      사용자의 질문에서 핵심 키워드를 추출하여 <strong>100개의 실존 인기 도서 데이터베이스</strong>에서 관련된 책을 먼저 검색(Retrieval)합니다. 
                      그 후, 검색된 책 정보를 <strong>Gemini 3.5-flash 모델</strong>의 프롬프트에 컨텍스트로 제공하여, 할루시네이션(허구 답변) 없이 정확한 책 정보만을 바탕으로 추천 응답을 생성(Generation)하는 선진적인 AI 설계 방식입니다.
                    </p>
                  </div>

                  <div className="border-t border-white/5 pt-4 space-y-2">
                    <h4 className="text-xs font-bold text-zinc-400">질문 추천 템플릿</h4>
                    <div className="flex flex-col gap-2">
                      {recommendationChips.map((chip, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleSendMessage(chip)}
                          className="text-left text-[11px] p-2 bg-white/5 hover:bg-indigo-500/10 hover:text-indigo-400 border border-white/5 rounded-lg font-medium transition text-zinc-400 leading-snug"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-indigo-500/5 p-4 rounded-xl border border-indigo-500/10 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
                  <p className="text-[10px] text-zinc-500 leading-normal">
                    본 챗봇은 <strong>Gemini 3.5-flash</strong> 인메모리 RAG 아키텍처를 사용하여 실존하는 도서 데이터의 순위와 정보를 실시간 매핑해 줍니다.
                  </p>
                </div>
              </div>

              {/* 오른쪽 메인 챗 레이아웃 */}
              <div className="lg:col-span-3 bg-[#0a0a0f] rounded-2xl border border-white/5 shadow-2xl flex flex-col overflow-hidden h-full">
                {/* 챗 상단 프로필 헤더 */}
                <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between bg-white/[0.01]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white relative shadow-[0_0_15px_rgba(99,102,241,0.5)]">
                      <Sparkles className="w-5 h-5" />
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#0a0a0f] rounded-full animate-pulse"></span>
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-sm sm:text-base">북메이트 (BookMate)</h3>
                      <p className="text-xs text-zinc-500">RAG 기반 지능형 도서 추천 상담원</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 hidden sm:inline-block">API Model: Gemini 3.5 Flash</span>
                </div>

                {/* 메시지 영역 */}
                <div className="flex-1 p-5 overflow-y-auto space-y-5 bg-black/[0.15]">
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === "user" ? "items-end" : "items-start"
                      } space-y-1.5`}
                    >
                      <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium">
                        <span>{msg.role === "user" ? "나" : "북메이트"}</span>
                        <span>•</span>
                        <span>
                          {msg.timestamp.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          msg.role === "user"
                            ? "bg-indigo-600/30 text-white rounded-tr-none border border-indigo-500/20 shadow-md"
                            : "bg-[#101018] text-zinc-100 border border-white/5 rounded-tl-none shadow-md"
                        }`}
                      >
                        {msg.content}

                        {/* RAG Retrieval Source UI (북메이트 추천 시 검색 근거가 된 실제 도서 목록 표시) */}
                        {msg.role === "assistant" && msg.retrievedBooks && msg.retrievedBooks.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-white/5 space-y-2">
                            <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wide flex items-center gap-1.5">
                              <Check className="w-3.5 h-3.5 text-indigo-400" /> 추천 근거 실존 도서 (RAG Source)
                            </p>
                            <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-thin">
                              {msg.retrievedBooks.map((book) => (
                                <div
                                  key={book.rank}
                                  onClick={() => setSelectedBook(book)}
                                  className="shrink-0 w-44 bg-white/5 hover:bg-indigo-500/10 border border-white/10 p-2.5 rounded-xl cursor-pointer transition text-left"
                                >
                                  <p className="text-[10px] font-bold text-zinc-500 font-mono uppercase truncate">{book.publisher}</p>
                                  <h5 className="font-bold text-white text-xs mt-1 line-clamp-1 hover:text-indigo-400 transition">
                                    {book.title}
                                  </h5>
                                  <div className="flex items-center justify-between mt-2">
                                    <span className="text-[10px] font-semibold text-amber-400 bg-amber-400/10 border border-amber-400/20 px-1.5 py-0.5 rounded-sm">
                                      ★ {book.rating}
                                    </span>
                                    <span className="text-[10px] font-bold text-white font-mono">
                                      {book.discountPrice.toLocaleString()}원
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="flex flex-col items-start space-y-1.5">
                      <div className="flex items-center gap-2 text-zinc-500 font-medium">
                        <span>북메이트</span>
                        <span>•</span>
                        <span className="italic">생각 중...</span>
                      </div>
                      <div className="bg-[#101018] text-zinc-100 border border-white/5 rounded-2xl rounded-tl-none px-4 py-3 shadow-xs space-y-2 max-w-[85%]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-indigo-400 font-bold uppercase animate-pulse">RAG 분석 및 도서 매칭 중</span>
                        </div>
                        <div className="space-y-1.5 w-60">
                          <div className="h-3.5 bg-white/5 rounded-md animate-pulse w-full"></div>
                          <div className="h-3.5 bg-white/5 rounded-md animate-pulse w-5/6"></div>
                          <div className="h-3.5 bg-white/5 rounded-md animate-pulse w-4/5"></div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* 입력창 바닥 */}
                <div className="p-4 border-t border-white/5 bg-white/[0.01]">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendMessage();
                    }}
                    className="flex gap-2.5 items-center"
                  >
                    <input
                      type="text"
                      placeholder="도서 추천에 관한 무엇이든 질문하세요..."
                      value={userInput}
                      onChange={(e) => setUserInput(e.target.value)}
                      disabled={chatLoading}
                      className="flex-1 px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-[#0a0a0f] transition"
                    />
                    <button
                      type="submit"
                      disabled={!userInput.trim() || chatLoading}
                      className="p-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 transition shadow-[0_0_15px_rgba(99,102,241,0.5)] flex items-center justify-center shrink-0"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </form>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* 도서 상세 모달 팝업 */}
      <AnimatePresence>
        {selectedBook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
            onClick={() => setSelectedBook(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="bg-[#0a0a0f] rounded-3xl shadow-2xl border border-white/10 max-w-xl w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 모달 도서 비주얼 헤더 */}
              <div className="relative h-44 sm:h-48 bg-gradient-to-br from-indigo-600 to-indigo-900 p-6 flex flex-col justify-end text-white border-b border-white/5">
                <button
                  onClick={() => setSelectedBook(null)}
                  className="absolute top-4 right-4 p-1.5 bg-black/30 hover:bg-black/50 text-white rounded-full transition"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="absolute top-4 left-6 bg-white/15 border border-white/10 text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
                  순위 {selectedBook.rank}위
                </div>
                <BookOpen className="w-24 h-24 text-white/5 absolute -right-3 -bottom-3 transform rotate-12" />
                <div className="space-y-1.5 max-w-[85%]">
                  <span className="text-[10px] font-bold text-indigo-200 bg-indigo-500/20 border border-indigo-500/30 px-2.5 py-0.5 rounded-md uppercase tracking-wider">
                    {selectedBook.publisher}
                  </span>
                  <h3 className="font-extrabold text-white text-base sm:text-lg leading-snug line-clamp-2">
                    {selectedBook.title}
                  </h3>
                </div>
              </div>

              {/* 모달 상세 스펙 명세 */}
              <div className="p-6 space-y-5 text-zinc-300">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                    <p className="text-[10px] text-zinc-500 font-medium">저자</p>
                    <p className="text-sm font-bold text-white mt-0.5 truncate">{selectedBook.author}</p>
                  </div>
                  <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                    <p className="text-[10px] text-zinc-500 font-medium">출판일</p>
                    <p className="text-sm font-bold text-white mt-0.5">{selectedBook.publishDate}</p>
                  </div>
                </div>

                {/* 인포그래픽 데이터 스탯 */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center text-center">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400/20" />
                    <p className="text-[9px] text-zinc-500 font-medium mt-1">평점</p>
                    <p className="text-sm font-extrabold text-white mt-0.5 font-mono">{selectedBook.rating}점</p>
                  </div>

                  <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center text-center">
                    <MessageSquare className="w-4 h-4 text-cyan-400" />
                    <p className="text-[9px] text-zinc-500 font-medium mt-1">리뷰 수</p>
                    <p className="text-sm font-extrabold text-white mt-0.5 font-mono">{selectedBook.reviews.toLocaleString()}개</p>
                  </div>

                  <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center text-center">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <p className="text-[9px] text-zinc-500 font-medium mt-1">판매지수</p>
                    <p className="text-sm font-extrabold text-white mt-0.5 font-mono">{selectedBook.salesIndex.toLocaleString()}</p>
                  </div>
                </div>

                {/* 가격 정보 */}
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-400">도서 구매 가격</span>
                  <div className="text-right">
                    <span className="text-xs text-zinc-500 line-through font-mono">{selectedBook.price.toLocaleString()}원</span>
                    <div className="flex items-center gap-1.5 mt-0.5 justify-end">
                      <span className="text-lg font-extrabold text-white font-mono">
                        {selectedBook.discountPrice.toLocaleString()}원
                      </span>
                      {selectedBook.price > selectedBook.discountPrice && (
                        <span className="text-xs font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.5 rounded-sm">
                          {Math.round(((selectedBook.price - selectedBook.discountPrice) / selectedBook.price) * 100)}% 할인
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 추천받기 다이내믹 트리거 */}
                <button
                  onClick={() => {
                    setActiveTab("chatbot");
                    setSelectedBook(null);
                    handleSendMessage(`"${selectedBook.title}" 책과 비슷하거나 연관된 다른 추천 도서가 있을까요? 해당 도서만의 특징도 같이 분석해 주세요!`);
                  }}
                  className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl text-sm hover:bg-indigo-700 transition shadow-[0_0_15px_rgba(99,102,241,0.5)] flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" /> 이 책과 유사한 추천 분석하기
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
