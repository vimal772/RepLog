
import express from "express";
import crypto from "node:crypto";

import pool from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const workoutRoute = express.Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidCalendarDate(str) {
  if (typeof str !== "string" || !DATE_RE.test(str)) return false;

  const d = new Date(`${str}T00:00:00Z`);

  return (
    !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === str
  );
}

function todayLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}`;
}

function validateWorkout({ date, exercises, notes }) {
  const errors = [];

  if (date !== undefined && !isValidCalendarDate(date)) {
    errors.push("date must be a valid date in YYYY-MM-DD format");
  }

  if (!Array.isArray(exercises) || exercises.length === 0) {
    errors.push("exercises must be a non-empty array");
  } else {
    exercises.forEach((ex, i) => {
      const p = `exercises[${i}]`;

      if (typeof ex?.name !== "string" || ex.name.trim() === "") {
        errors.push(`${p}.name must be a non-empty string`);
      }

      if (!Number.isInteger(ex?.sets) || ex.sets <= 0) {
        errors.push(`${p}.sets must be a positive integer`);
      }

      if (!Number.isInteger(ex?.reps) || ex.reps <= 0) {
        errors.push(`${p}.reps must be a positive integer`);
      }

      if (!Number.isFinite(ex?.weight) || ex.weight < 0) {
        errors.push(`${p}.weight must be a finite number, zero or greater`);
      }
    });
  }

  if (notes !== undefined && typeof notes !== "string") {
    errors.push("notes must be a string");
  }

  return errors;
}

// GET ALL USER WORKOUTS
workoutRoute.get("/", authMiddleware, async (req, res) => {
  const userId = req.user.id;

  if (!userId) {
    return res.status(401).json({
      message: "unauthorized invalid token",
    });
  }

  try {
    const result = await pool.query(
      `SELECT
        id,
        user_id AS "userId",
        date::text AS date,
        exercises,
        notes,
        created_at AS "createdAt"
       FROM public.workouts
       WHERE user_id = $1
       ORDER BY date DESC, created_at DESC`,
      [userId]
    );

    return res.status(200).json({
      message: "success",
      usersWorkout: result.rows,
    });
  } catch (error) {
    console.error("Getting workouts failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// CREATE WORKOUT
workoutRoute.post("/", authMiddleware, async (req, res) => {
  const userId = req.user.id;

  if (!userId) {
    return res.status(401).json({
      message: "unauthorized invalid token",
    });
  }

  const { date, exercises, notes } = req.body || {};

  const errors = validateWorkout({ date, exercises, notes });

  if (errors.length > 0) {
    return res.status(400).json({
      message: "Validation failed",
      errors,
    });
  }

  try {
    const workout = {
      id: crypto.randomUUID(),
      userId,
      date: date ?? todayLocal(),
      exercises: exercises.map(({ name, sets, reps, weight }) => ({
        name: name.trim(),
        sets,
        reps,
        weight,
      })),
      notes: notes?.trim() || "",
      createdAt: new Date().toISOString(),
    };

    await pool.query(
      `INSERT INTO public.workouts
        (id, user_id, date, exercises, notes, created_at)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6)`,
      [
        workout.id,
        workout.userId,
        workout.date,
        JSON.stringify(workout.exercises),
        workout.notes,
        workout.createdAt,
      ]
    );

    return res.status(201).json(workout);
  } catch (error) {
    console.error("Creating workout failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// UPDATE WORKOUT
workoutRoute.put("/:id", authMiddleware, async (req, res) => {
  const workoutId = req.params.id;

  if (!workoutId || !UUID_RE.test(workoutId)) {
    return res.status(400).json({
      message: "Invalid Workout Id",
    });
  }

  const userId = req.user.id;

  if (!userId) {
    return res.status(401).json({
      message: "unauthorized invalid token",
    });
  }

  const { date, exercises, notes } = req.body || {};

  const errors = validateWorkout({ date, exercises, notes });

  if (errors.length > 0) {
    return res.status(400).json({
      message: "Validation failed",
      errors,
    });
  }

  try {
    // Find existing workout
    const existingResult = await pool.query(
      `SELECT
        id,
        user_id AS "userId",
        date::text AS date,
        exercises,
        notes,
        created_at AS "createdAt"
       FROM public.workouts
       WHERE id = $1`,
      [workoutId]
    );

    const existingWorkout = existingResult.rows[0];

    if (!existingWorkout) {
      return res.status(404).json({
        message: "Workout does not exist for this id" + workoutId,
      });
    }

    // Check workout ownership
    if (existingWorkout.userId !== userId) {
      return res.status(403).json({
        message: "Given workout id is not for authenticated user",
      });
    }

    const updatedWorkout = {
      id: existingWorkout.id,
      userId: existingWorkout.userId,
      date: date ?? existingWorkout.date,
      exercises: exercises.map(({ name, sets, reps, weight }) => ({
        name: name.trim(),
        sets,
        reps,
        weight,
      })),
      notes: notes?.trim() ?? existingWorkout.notes ?? "",
      createdAt: existingWorkout.createdAt,
    };

    // Update PostgreSQL
    const result = await pool.query(
      `UPDATE public.workouts
       SET date = $1,
           exercises = $2::jsonb,
           notes = $3
       WHERE id = $4 AND user_id = $5
       RETURNING
         id,
         user_id AS "userId",
         date::text AS date,
         exercises,
         notes,
         created_at AS "createdAt"`,
      [
        updatedWorkout.date,
        JSON.stringify(updatedWorkout.exercises),
        updatedWorkout.notes,
        workoutId,
        userId,
      ]
    );

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error("Updating workout failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// DELETE WORKOUT
workoutRoute.delete("/:id", authMiddleware, async (req, res) => {
  const workoutId = req.params.id;

  if (!workoutId || !UUID_RE.test(workoutId)) {
    return res.status(400).json({
      message: "Invalid Workout Id",
    });
  }

  const userId = req.user.id;

  if (!userId) {
    return res.status(401).json({
      message: "unauthorized invalid token",
    });
  }

  try {
    // Find workout
    const existingResult = await pool.query(
      `SELECT user_id
       FROM public.workouts
       WHERE id = $1`,
      [workoutId]
    );

    const existingWorkout = existingResult.rows[0];

    if (!existingWorkout) {
      return res.status(404).json({
        message: "Workout does not exist for this id" + workoutId,
      });
    }

    // Check ownership
    if (existingWorkout.user_id !== userId) {
      return res.status(403).json({
        message: "Given workout id is not for authenticated user",
      });
    }

    // Delete workout
    await pool.query(
      `DELETE FROM public.workouts
       WHERE id = $1 AND user_id = $2`,
      [workoutId, userId]
    );

    return res.status(200).json({
      message: "Workout deleted successfully",
    });
  } catch (error) {
    console.error("Deleting workout failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

export default workoutRoute;
