// =========================
// Advanced Movie Review API
// ONE FILE VERSION
// =========================

const express = require("express");
const cors = require("cors");
const fs = require("fs-extra");
const { v4: uuidv4 } = require("uuid");
require("dotenv").config();
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

// Startup and global error logging to aid debugging when running the server
console.log(`Starting server (cwd=${process.cwd()})`);
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err && err.stack ? err.stack : err);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection:", reason);
});

// =========================
// DATA FILE (same folder)
// =========================
const moviesFile = path.join(__dirname, "movies.json");

// Create file if missing
if (!fs.existsSync(moviesFile)) {
  fs.writeJSONSync(moviesFile, []);
}

// Helpers
async function readReviews() {
  return fs.readJSON(moviesFile);
}
async function writeReviews(data) {
  return fs.writeJSON(moviesFile, data, { spaces: 2 });
}

// =========================
// SIMPLE AUTH MIDDLEWARE
// =========================
function auth(req, res, next) {
  const key = req.headers["x-api-key"];
  if (!key || key !== process.env.API_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.user = key; // identifies the user
  next();
}

// =========================
//       POST /api/movies
// =========================
app.post("/api/movies", auth, async (req, res) => {
  const { movieTitle, director, reviewText, rating, tags } = req.body;

  if (!movieTitle || !director || !reviewText || !rating) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  let reviews = await readReviews();

  // prevent duplicate for same user
  const duplicate = reviews.find(
    (r) => r.movieTitle === movieTitle && r.user === req.user
  );
  if (duplicate) {
    return res.status(409).json({ error: "Duplicate review from same user" });
  }

  const newReview = {
    id: uuidv4(),
    movieTitle,
    director,
    reviewText,
    rating,
    tags: tags || [],
    user: req.user,
    createdAt: new Date()
  };

  reviews.push(newReview);
  await writeReviews(reviews);

  res.json(newReview);
});

// =========================
//        GET /api/movies
// =========================
app.get("/api/movies", auth, async (req, res) => {
  try {
    let reviews = await readReviews();

    const { director, rating, tag, sort } = req.query;

    if (director) reviews = reviews.filter(r => r.director === director);
    if (rating) reviews = reviews.filter(r => String(r.rating) === String(rating));
    if (tag) reviews = reviews.filter(r => r.tags.includes(tag));

    // Sorting
    if (sort === "rating_asc") reviews.sort((a,b) => a.rating - b.rating);
    if (sort === "rating_desc") reviews.sort((a,b) => b.rating - a.rating);
    if (sort === "date_asc") reviews.sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt));
    if (sort === "date_desc") reviews.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(reviews);
  } catch (err) {
    res.status(500).json({ error: "Corrupted JSON file" });
  }
});

// =========================
//      PUT /api/movies/:id
// =========================
app.put("/api/movies/:id", auth, async (req, res) => {
  const { id } = req.params;
  const { reviewText, rating, tags } = req.body;

  let reviews = await readReviews();
  const review = reviews.find(r => r.id === id);

  if (!review) {
    return res.status(404).json({ error: "Review not found" });
  }

  if (review.user !== req.user) {
    return res.status(403).json({ error: "Not authorized to update this review" });
  }

  if (reviewText) review.reviewText = reviewText;
  if (rating) review.rating = rating;
  if (tags) review.tags = tags;

  await writeReviews(reviews);
  res.json(review);
});

// =========================
//   DELETE /api/movies/:id
// =========================
app.delete("/api/movies/:id", auth, async (req, res) => {
  const { id } = req.params;

  let reviews = await readReviews();
  const index = reviews.findIndex(r => r.id === id);

  if (index === -1) {
    return res.status(404).json({ error: "Review not found" });
  }

  if (reviews[index].user !== req.user) {
    return res.status(403).json({ error: "Not allowed to delete this review" });
  }

  reviews.splice(index, 1);
  await writeReviews(reviews);

  res.json({ success: true });
});

// Root route and fallback 404
app.get("/", (req, res) => {
  res.send("Movie Review API is running.");
});

// Fallback for unknown routes — return JSON for API clarity
app.use((req, res) => {
  res.status(404).json({ error: "Not Found" });
});

// =========================
// START SERVER
// =========================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server listening at http://localhost:${PORT}`));
