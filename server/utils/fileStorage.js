
import {
  readFile,
  writeFile,
  rename,
  mkdir,
} from "node:fs/promises";

import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const userPath = join(__dirname, "../data");

const approved_paths = {
  users: join(userPath, "users.json"),
  workouts: join(userPath, "workouts.json"),
};

// Create the data directory and JSON file if they don't exist
async function ensureFileExists(fileType) {
  const path = approved_paths[fileType];

  await mkdir(userPath, { recursive: true });

  try {
    await writeFile(path, "[]", { flag: "wx" });
  } catch (error) {
    // File already exists - preserve its contents
    if (error.code !== "EEXIST") {
      throw error;
    }
  }

  return path;
}

export async function readJson(fileType) {
  try {
    if (!fileType || !approved_paths[fileType]) {
      return "Invalid path given " + fileType;
    }

    const path = await ensureFileExists(fileType);

    const data = await readFile(path, "utf8");
    const json = JSON.parse(data);

    return json;
  } catch (error) {
    console.warn("Reading file failed", error);
    throw error;
  }
}

export async function writeJson(data, fileType) {
  try {
    if (!Array.isArray(data)) {
      return "Invalid data given";
    }

    if (!fileType || !approved_paths[fileType]) {
      return "Unsupported file type used " + fileType;
    }

    const path = await ensureFileExists(fileType);

    const jsonData = JSON.stringify(data);

    const targetDir = dirname(path);
    const targetName = basename(path);

    const tempPath = join(
      targetDir,
      `.tmp_${randomUUID()}_${targetName}`
    );

    await writeFile(tempPath, jsonData, "utf8");
    await rename(tempPath, path);

    return "Success";
  } catch (error) {
    console.warn("Writing a file failed", error);
    throw error;
  }
}
