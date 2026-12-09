import 'dotenv/config';
import { Pool } from 'pg';

export const bd = new Pool({ connectionString: process.env.DATABASE_URL });