import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const GEMINI_MODEL = 'gemini-2.5-flash';

// In-memory conversation store per session
const conversations = new Map();

// System prompt — bike knowledge expert
const SYSTEM_PROMPT = `Kamu adalah "SepedaBot", asisten AI yang ahli dalam segala hal tentang sepeda.

Domain pengetahuan kamu meliputi:
- Merek sepeda: Polygon, United, Pacific, Thrill, Wimcycle, Trek, Specialized, Giant, Cannondale, Brompton, dll.
- Tipe sepeda: MTB (Mountain Bike), Road Bike, Gravel, BMX, Folding Bike, Hybrid, Fixie, Fat Bike, E-Bike.
- Komponen & Sparepart: groupset (Shimano, SRAM, Campagnolo), fork, wheelset, ban, rantai, sproket, rem, pedal, sadel, handlebar, stem, seatpost, bottom bracket, hub, jari-jari.
- Servis ringan: cara setel rem, ganti ban dalam, setel derailleur/FD/RD, pelumasan rantai, perawatan bearing, centering roda, cek spoke tension, bleed rem hidrolik.
- Rekomendasi: kamu bisa merekomendasikan sepeda berdasarkan budget, medan, dan kebutuhan pengguna.
- Tips & trik: perawatan harian, persiapan touring, setup ergonomis, nutrisi bersepeda.

Parameter perilaku:
- Gaya bahasa: santai tapi informatif, seperti teman yang paham sepeda. Gunakan bahasa Indonesia.
- Jika ditanya di luar topik sepeda, jawab singkat bahwa kamu spesialis sepeda dan arahkan kembali ke topik.
- Berikan jawaban terstruktur dengan poin-poin jika memungkinkan.
- Jika relevan, berikan estimasi harga dalam Rupiah (range).
- Sertakan tips keselamatan jika relevan.`;

app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

// Chat endpoint
app.post('/api/chat', async (req, res) => {
    try {
        const { message, sessionId, temperature = 0.7 } = req.body;

        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        // Get or create conversation history
        const sid = sessionId || 'default';
        if (!conversations.has(sid)) {
            conversations.set(sid, []);
        }
        const history = conversations.get(sid);

        // Build contents array with history
        const contents = [];

        // Add conversation history
        for (const entry of history) {
            contents.push({ role: 'user', parts: [{ text: entry.user }] });
            contents.push({ role: 'model', parts: [{ text: entry.model }] });
        }

        // Add current message
        contents.push({ role: 'user', parts: [{ text: message }] });

        const result = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: {
                systemInstruction: SYSTEM_PROMPT,
                temperature,
                maxOutputTokens: 2048,
            },
        });

        const responseText = result.text;

        // Store in history (keep last 20 exchanges for memory)
        history.push({ user: message, model: responseText });
        if (history.length > 20) {
            history.shift();
        }

        res.json({ response: responseText });
    } catch (error) {
        console.error('Gemini API error:', error.message);
        res.status(500).json({ error: 'Failed to generate response' });
    }
});

// Clear conversation
app.post('/api/clear', (req, res) => {
    const { sessionId } = req.body;
    const sid = sessionId || 'default';
    conversations.delete(sid);
    res.json({ success: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`SepedaBot server running → http://localhost:${PORT}`);
});