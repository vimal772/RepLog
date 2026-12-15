import "dotenv/config";
import bcrypt from "bcrypt";
import pool from "./config/db.js";

const email = "gameralpha100@gmail.com";
const password = "alpha@772002";

async function testPassword() {
  try {
    const result = await pool.query(
      `SELECT password_hash
       FROM users
       WHERE email = $1`,
      [email.trim().toLowerCase()]
    );

    if (!result.rows.length) {
      console.log("User not found");
      return;
    }

    const hash = result.rows[0].password_hash;

    console.log("Hash exists:", Boolean(hash));
    console.log("Hash format:", hash.substring(0, 7));

    const matched = await bcrypt.compare(password, hash);

    console.log("Password matched:", matched);
  } catch (error) {
    console.error(error);
  } finally {
    await pool.end();
  }
}

testPassword();