import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// JSON 바디 파서 및 URL-encoded 파서 등록
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Gemini AI 클라이언트 설정
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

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

let booksCache: Book[] = [];

// CSV 파싱 헬퍼 함수 (따옴표를 고려한 수동 파싱)
function parseCSV(csvText: string): Book[] {
  const lines = csvText.split(/\r?\n/);
  const result: Book[] = [];
  
  if (lines.length === 0) return result;
  
  // 첫 줄 헤더 제외
  const headers = lines[0].split(",");
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    const row: string[] = [];
    let inQuotes = false;
    let currentField = "";
    
    for (let j = 0; j < line.length; j++) {
      const char = line[j];
      
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        row.push(currentField.trim());
        currentField = "";
      } else {
        currentField += char;
      }
    }
    row.push(currentField.trim());
    
    if (row.length < 10) continue;
    
    // 할인가, 정가, 판매지수, 평점, 리뷰수 가공
    const rank = parseInt(row[0]) || 0;
    const title = row[1]?.replace(/^"|"$/g, "") || "";
    const author = row[2]?.replace(/^"|"$/g, "") || "";
    const publisher = row[3]?.replace(/^"|"$/g, "") || "";
    const publishDate = row[4]?.replace(/^"|"$/g, "") || "";
    const discountPrice = parseInt(row[5]) || 0;
    const price = parseInt(row[6]) || 0;
    const salesIndex = parseInt(row[7]) || 0;
    const rating = parseFloat(row[8]) || 0;
    const reviews = parseInt(row[9]) || 0;
    
    result.push({
      rank,
      title,
      author,
      publisher,
      publishDate,
      discountPrice,
      price,
      salesIndex,
      rating,
      reviews,
    });
  }
  
  return result;
}

// 도서 데이터 로드
function loadBooksData() {
  try {
    const csvPath = path.join(process.cwd(), "src", "data", "books.csv");
    if (fs.existsSync(csvPath)) {
      const csvText = fs.readFileSync(csvPath, "utf-8");
      booksCache = parseCSV(csvText);
      console.log(`Successfully loaded ${booksCache.length} books from books.csv`);
    } else {
      console.error(`books.csv not found at ${csvPath}`);
    }
  } catch (error) {
    console.error("Error loading books.csv:", error);
  }
}

// 서버 기동 시 데이터 로드
loadBooksData();

// API: 전체 도서 목록 조회
app.get("/api/books", (req, res) => {
  res.json({ books: booksCache });
});

// API: 통계 데이터 제공 (종합 대시보드용)
app.get("/api/dashboard/stats", (req, res) => {
  if (booksCache.length === 0) {
    return res.status(500).json({ error: "Books data not loaded" });
  }

  // 1. 출판사별 점유율 (상위 5개 및 기타)
  const publisherMap: Record<string, number> = {};
  booksCache.forEach((book) => {
    publisherMap[book.publisher] = (publisherMap[book.publisher] || 0) + 1;
  });
  const sortedPublishers = Object.entries(publisherMap)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }));
  const topPublishers = sortedPublishers.slice(0, 5);
  const otherPublishersCount = sortedPublishers.slice(5).reduce((sum, item) => sum + item.value, 0);
  if (otherPublishersCount > 0) {
    topPublishers.push({ name: "기타 출판사", value: otherPublishersCount });
  }

  // 2. 평점 분포 구간 분석 (9.0 미만, 9.0~9.4, 9.5~9.8, 9.9, 10.0)
  const ratingDist = [
    { name: "평점 10.0", count: 0 },
    { name: "9.5 ~ 9.9", count: 0 },
    { name: "9.0 ~ 9.4", count: 0 },
    { name: "9.0 미만", count: 0 },
  ];
  booksCache.forEach((book) => {
    if (book.rating === 10.0) {
      ratingDist[0].count++;
    } else if (book.rating >= 9.5) {
      ratingDist[1].count++;
    } else if (book.rating >= 9.0) {
      ratingDist[2].count++;
    } else {
      ratingDist[3].count++;
    }
  });

  // 3. 가격대 분석 (1.5만원 미만, 1.5만원~2만원, 2만원~2.5만원, 2.5만원~3만원, 3만원 초과)
  const priceDist = [
    { name: "1.5만원 미만", count: 0 },
    { name: "1.5만원 ~ 2만원 미만", count: 0 },
    { name: "2만원 ~ 2.5만원 미만", count: 0 },
    { name: "2.5만원 ~ 3만원 미만", count: 0 },
    { name: "3만원 이상", count: 0 },
  ];
  booksCache.forEach((book) => {
    const price = book.discountPrice;
    if (price < 15000) {
      priceDist[0].count++;
    } else if (price < 20000) {
      priceDist[1].count++;
    } else if (price < 25000) {
      priceDist[2].count++;
    } else if (price < 30000) {
      priceDist[3].count++;
    } else {
      priceDist[4].count++;
    }
  });

  // 4. 판매지수 Top 10 도서
  const topSalesBooks = [...booksCache]
    .sort((a, b) => b.salesIndex - a.salesIndex)
    .slice(0, 10)
    .map((b) => ({
      title: b.title.length > 25 ? b.title.substring(0, 25) + "..." : b.title,
      fullTitle: b.title,
      salesIndex: b.salesIndex,
      publisher: b.publisher,
      rating: b.rating
    }));

  // 5. 리뷰수 Top 10 도서
  const topReviewBooks = [...booksCache]
    .sort((a, b) => b.reviews - a.reviews)
    .slice(0, 10)
    .map((b) => ({
      title: b.title.length > 25 ? b.title.substring(0, 25) + "..." : b.title,
      fullTitle: b.title,
      reviews: b.reviews,
      publisher: b.publisher,
      rating: b.rating
    }));

  // 6. 전반적인 요약 정보
  const totalBooks = booksCache.length;
  const avgDiscountPrice = Math.round(booksCache.reduce((sum, b) => sum + b.discountPrice, 0) / totalBooks);
  const avgRating = parseFloat((booksCache.reduce((sum, b) => sum + b.rating, 0) / booksCache.filter(b => b.rating > 0).length).toFixed(2)) || 0;
  const totalSalesIndex = booksCache.reduce((sum, b) => sum + b.salesIndex, 0);

  res.json({
    summary: {
      totalBooks,
      avgDiscountPrice,
      avgRating,
      totalSalesIndex,
    },
    publishers: topPublishers,
    ratingDistribution: ratingDist,
    priceDistribution: priceDist,
    topSales: topSalesBooks,
    topReviews: topReviewBooks,
  });
});

// 키워드 매칭 기반의 RAG 검색 (Retrieval) 함수
function retrieveRelevantBooks(query: string, count: number = 5): Book[] {
  if (booksCache.length === 0) return [];
  
  // 사용자의 질문에서 검색 키워드를 분리 (영어 및 한글 단어 위주)
  const queryWords = query
    .toLowerCase()
    .replace(/[^\w\sㄱ-ㅎㅏ-ㅣ가-힣]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2); // 2글자 이상 키워드만 타겟팅

  if (queryWords.length === 0) {
    // 키워드가 없으면 판매지수 및 평점이 높은 기본 도서 추천
    return [...booksCache]
      .sort((a, b) => b.salesIndex - a.salesIndex)
      .slice(0, count);
  }

  // 각 책별로 키워드 매칭 점수 매기기
  const scoredBooks = booksCache.map((book) => {
    let score = 0;
    const searchTarget = `${book.title} ${book.author} ${book.publisher}`.toLowerCase();
    
    queryWords.forEach((word) => {
      // 1. 단어가 그대로 포함될 시 가중치 부여
      if (searchTarget.includes(word)) {
        score += 10;
        
        // 도서명에 포함되는 경우 보너스 점수
        if (book.title.toLowerCase().includes(word)) {
          score += 15;
        }
      }
      
      // 2. 부분 일치 혹은 연관성 매칭 (예: '파이썬' 과 'python', '클로드' 와 'claude', '제미나이' 와 'gemini' 맵핑)
      const aliases: Record<string, string[]> = {
        "파이썬": ["python", "파이썬", "py"],
        "클로드": ["claude", "클로드"],
        "제미나이": ["gemini", "제미나이", "지피티"],
        "챗gpt": ["gpt", "chatgpt", "챗gpt", "챗지피티"],
        "코딩": ["코딩", "coding", "프로그래밍", "개발자", "코드"],
        "교사": ["교사", "교실", "학교", "선생님", "수업"],
        "에듀테크": ["에듀테크", "수업", "수행평가", "생활기록부"],
        "엑셀": ["엑셀", "excel"],
        "디자인": ["디자인", "피그마", "캔바", "포토샵", "일러스트"],
        "영상": ["영상", "유튜브", "숏폼", "쇼츠", "릴스", "캡컷", "편집"],
        "창업": ["창업", "부업", "수익", "돈", "블로그", "스마트스토어"]
      };

      Object.entries(aliases).forEach(([key, list]) => {
        if (word.includes(key) || key.includes(word)) {
          list.forEach((alias) => {
            if (searchTarget.includes(alias)) {
              score += 5;
            }
          });
        }
      });
    });

    // 판매지수가 높고 평점이 좋은 책에 미세한 보너스 부여하여 랭킹 개선
    score += (book.salesIndex / 150000); 
    score += (book.rating * 0.1);

    return { book, score };
  });

  // 점수가 높은 순으로 정렬하여 반환
  return scoredBooks
    .filter((sb) => sb.score > 0.5) // 점수가 있는 것만
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((sb) => sb.book);
}

// API: RAG 기반 도서 추천 챗봇
app.post("/api/chat", async (req, res) => {
  const { messages } = req.body;
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Invalid messages array" });
  }

  // 가장 최근 질문 가져오기
  const latestMessage = messages[messages.length - 1];
  const userQuery = latestMessage.content;

  try {
    // 1. RAG 기법 적용: 연관 도서 5개 검색 (Retrieval)
    const retrievedBooks = retrieveRelevantBooks(userQuery, 6);

    // 2. 검색 결과가 없을 경우, 기본적으로 판매지수 높은 베스트셀러를 제공
    const finalBooks = retrievedBooks.length > 0 
      ? retrievedBooks 
      : [...booksCache].sort((a, b) => b.salesIndex - a.salesIndex).slice(0, 5);

    // 3. Gemini Prompt 설계
    const booksContext = finalBooks.map((b, idx) => {
      return `[도서 ${idx + 1}]
순위: ${b.rank}위
도서명: ${b.title}
저자: ${b.author}
출판사: ${b.publisher}
출판일: ${b.publishDate}
할인가: ${b.discountPrice}원 (정가: ${b.price}원)
판매지수: ${b.salesIndex}
평점: ${b.rating}점
리뷰수: ${b.reviews}개
`;
    }).join("\n");

    const systemInstruction = `당신은 대한민국 최고의 도서 추천 전문가 AI '북메이트(BookMate)'입니다. 
제공된 [도서 목록 콘텍스트]를 깊이 있게 분석하고, 사용자의 질문 의도를 정확하게 파악하여 가장 알맞은 도서를 선별하고 정성스럽게 추천해 주십시오.

[답변 가이드라인]
1. 반드시 제공된 [도서 목록 콘텍스트]에 존재하는 실존 도서만을 활용하여 추천 답변을 구성하세요. 없는 도서를 지어내면 절대로 안 됩니다(할루시네이션 방지).
2. 추천 시 각 도서의 특징(저자, 출판사, 가격, 평점 등)을 언급하고, 사용자의 요구사항과 이 책이 어떻게 연결되는지 명확히 설명해 주세요.
3. 판매지수가 높거나 평점이 9.8~10.0에 달하는 독보적인 추천 책은 특별히 하이라이트해서 권장해주세요.
4. 사용자가 친근하게 느낄 수 있도록 신뢰감 있고 매끄러운 어조의 한국어 경어체로 작성하세요. 가독성을 위해 마크다운 포맷(글머리 기호, 굵은 글씨 등)을 풍부하게 사용해 주세요.
5. 책을 여러 권 나열해 주기만 하지 말고, 독자의 수준(초보자, 실무자, 교사 등)에 맞는 도서 로드맵이나 단계별 도서 선택 팁도 함께 친절하게 제시해 주면 좋습니다.`;

    const prompt = `[사용자 질문]
"${userQuery}"

[도서 목록 콘텍스트 (검색 결과)]
${booksContext}

위 콘텍스트 정보를 충실하게 활용해 사용자의 질문에 화답하고, 맞춤형 책을 정성껏 추천해 주세요.`;

    // 4. Gemini API 호출
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const aiResponseText = response.text || "죄송합니다. 추천 도서를 찾지 못했습니다.";

    // 5. 추천 근거 정보(retrievedBooks)와 함께 응답
    res.json({
      role: "assistant",
      content: aiResponseText,
      retrievedBooks: finalBooks,
    });

  } catch (error: any) {
    console.error("Gemini API Error in /api/chat:", error);
    res.status(500).json({ 
      error: "AI 챗봇 처리 중 오류가 발생했습니다. API 키 구성을 확인해주세요.",
      details: error.message 
    });
  }
});

// Vite 미들웨어 및 정적 에셋 설정 (Full-Stack 구조)
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Express Server] Dev server listening on http://localhost:${PORT}`);
  });
}

startServer();
