
import express from "express";

import pool from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const profileRouter = express.Router();

const allowedSexValues = ["male", "female", "other"];

const allowedWorkoutSplits = [
  "push_pull_legs",
  "upper_lower",
  "full_body",
  "bro_split",
];

// GET PROFILE
profileRouter.get("/", authMiddleware, async (req, res) => {
  const userID = req.user.id;

  if (!userID) {
    return res.status(401).json({
      message: "unauthorized invalid token",
    });
  }

  try {
    // Fetch profile from PostgreSQL
    const result = await pool.query(
      `SELECT profile
       FROM public.users
       WHERE id = $1`,
      [userID]
    );

    const existingUser = result.rows[0];

    if (!existingUser) {
      return res.status(404).json({
        message: "user not found",
      });
    }

    if (!existingUser.profile) {
      return res.status(404).json({
        message: "user dont have profile yet",
      });
    }

    return res.status(200).json({
      message: "success",
      profile: existingUser.profile,
    });

  } catch (error) {
    console.error("Getting profile failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// UPDATE PROFILE
profileRouter.put("/", authMiddleware, async (req, res) => {
  const {
    age,
    sex,
    height,
    weight,
    targetWeight,
    workoutSplit,
  } = req.body || {};

  // Input validation
  if (
    !Number.isFinite(age) ||
    !sex ||
    !Number.isFinite(height) ||
    !Number.isFinite(weight) ||
    !Number.isFinite(targetWeight) ||
    typeof age !== "number" ||
    typeof height !== "number" ||
    typeof weight !== "number" ||
    typeof targetWeight !== "number" ||
    typeof sex !== "string" ||
    typeof workoutSplit !== "string" ||
    !Number.isInteger(age) ||
    age < 16 ||
    age > 100 ||
    height <= 0 ||
    weight <= 0 ||
    targetWeight <= 0 ||
    !allowedSexValues.includes(sex.trim().toLowerCase()) ||
    !allowedWorkoutSplits.includes(
      workoutSplit.trim().toLowerCase()
    )
  ) {
    return res.status(400).json({
      message: "Invalid inputs. Please check all profile fields.",
    });
  }

  const userID = req.user.id;

  if (!userID) {
    return res.status(401).json({
      message: "unautherized invalid token",
    });
  }

  try {
    // Create updated profile
    const newProfile = {
      age,
      sex: sex.trim().toLowerCase(),
      height,
      weight,
      targetWeight,
      workoutSplit: workoutSplit.trim().toLowerCase(),
    };

    // Update profile in PostgreSQL
    const result = await pool.query(
      `UPDATE public.users
       SET profile = $1::jsonb
       WHERE id = $2
       RETURNING profile`,
      [JSON.stringify(newProfile), userID]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "user not found",
      });
    }

    return res.status(200).json({
      message: "profile added/updated successfully",
      profile: result.rows[0].profile,
    });

  } catch (error) {
    console.error("Updating profile failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

export default profileRouter;
