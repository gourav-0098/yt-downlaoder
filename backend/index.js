require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const youtubeRoutes = require('./src/routes/youtubeRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Rate Limiter: 100 requests per 15 minutes
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { error: "Too many requests from this IP, please try again after 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
});

// app.use('/api', limiter);

// Routes
app.use('/api/youtube', youtubeRoutes);

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
