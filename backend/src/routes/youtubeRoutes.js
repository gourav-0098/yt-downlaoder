const express = require('express');
const router = express.Router();
const youtubeController = require('../controllers/youtubeController');

router.get('/search', youtubeController.searchVideos);
router.get('/formats/:videoId', youtubeController.getFormats);
router.get('/download/:videoId', youtubeController.startDownload);
router.get('/status/:jobId', youtubeController.getStatus);
router.get('/file/:jobId', youtubeController.getProcessedFile);
router.get('/direct-download/:videoId', youtubeController.directDownload);
router.get('/recommend/:videoId', youtubeController.getRecommendations);
router.get('/comments/:videoId', youtubeController.getComments);

module.exports = router;
