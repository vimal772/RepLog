import express from "express";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

import pool from "../config/db.js";

const router = express.Router();

const saltRounds = 10;
const secret_key = process.env.JWT_SECRET;

// Hash password
async function hashPassword(password) {
  try {
    return await bcrypt.hash(password, saltRounds);
  } catch (error) {
    console.error("Password hashing failed:", error);
    throw new Error("Failure while hashing password");
  }
}

// Signup
router.post("/signup", async (req, res) => {
  const { name, email, password } = req.body || {};

  // Input validation
  if (
    !name ||
    !email ||
    !password ||
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    return res.status(400).json({
      message: "Invalid inputs given",
    });
  }

  if (name.trim() === "" || email.trim() === "") {
    return res.status(400).json({
      message: "Name or email cannot be empty",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      message: "Password cannot be less than 8 characters",
    });
  }

  const normalizedMail = email.trim().toLowerCase();

  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  if (!emailRegex.test(normalizedMail)) {
    return res.status(400).json({
      message: "Email format mismatch",
    });
  }

  try {
    const normalizedName = name.trim();

    // Hash password
    const hashedPw = await hashPassword(password);

    // Generate user ID
    const id = crypto.randomUUID();

    // Insert user into PostgreSQL
    await pool.query(
      `INSERT INTO public.users
       (id, name, email, password_hash)
       VALUES ($1, $2, $3, $4)`,
      [id, normalizedName, normalizedMail, hashedPw],
    );

    return res.status(201).json({
      name: normalizedName,
      email: normalizedMail,
    });
  } catch (error) {
    let status = 500;
    let message = "Internal server error";

    // PostgreSQL unique constraint violation
    if (error.code === "23505") {
      status = 409;
      message = "Duplicate mail found";
    }

    console.error("Signup failed:", error);

    return res.status(status).json({
      message,
    });
  }
});

// Login
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};

  // Input validation
  if (
    !email ||
    !password ||
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    return res.status(400).json({
      message: "Invalid inputs given",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      message: "Password cannot be less than 8 characters",
    });
  }

  const normalizedMail = email.trim().toLowerCase();

  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  if (!emailRegex.test(normalizedMail)) {
    return res.status(400).json({
      message: "Email format mismatch",
    });
  }

  try {
    // Find user in PostgreSQL
    const result = await pool.query(
      `SELECT id, name, email, password_hash
       FROM public.users
       WHERE LOWER(email) = $1`,
      [normalizedMail],
    );
    const existingUser = result.rows[0];

    if (!existingUser) {
      return res.status(401).json({
        message: "Given email does not registed in rep log",
      });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, existingUser.password_hash);
    console.log("Login debug:", {
      email: normalizedMail,
      userFound: Boolean(existingUser),
      hashPrefix: existingUser?.password_hash?.substring(0, 7),
      passwordLength: password.length,
      isMatch,
    });

    if (!isMatch) {
      return res.status(401).json({
        message: "Unauthorized failed password match",
      });
    }

    if (!secret_key) {
      console.error("JWT_SECRET is missing");
      return res.status(500).json({
        message: "Internal server error",
      });
    }

    // Generate JWT
    const token = jwt.sign({ id: existingUser.id }, secret_key, {
      expiresIn: "1h",
    });

    return res.status(200).json({
      message: "Login success",
      token,
    });
  } catch (error) {
    console.error("Login failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

export default router;
