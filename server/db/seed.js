import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from './pool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function seed() {
  console.log('--- Starting Database Seeding ---');
  let client;

  try {
    client = await pool.connect();
    console.log('Successfully connected to Supabase PostgreSQL database.');

    // 1. Read and execute schema.sql
    const schemaPath = path.join(__dirname, 'schema.sql');
    console.log(`Reading schema from ${schemaPath}...`);
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    console.log('Recreating jobs table...');
    await client.query(schemaSql);
    console.log('Jobs table created successfully.');

    // 2. Read seed_data.json
    const seedPath = path.join(__dirname, '../../seed_data.json');
    console.log(`Reading seed data from ${seedPath}...`);
    const rawData = fs.readFileSync(seedPath, 'utf8');
    const jobsData = JSON.parse(rawData);
    console.log(`Found ${jobsData.length} records to seed.`);

    // 3. Insert records within a transaction
    await client.query('BEGIN');

    const insertQuery = `
      INSERT INTO jobs (
        company,
        city,
        company_type,
        role_title,
        job_id,
        career_page_url,
        job_posting_url,
        source_referral,
        application_status,
        priority,
        application_deadline,
        date_applied,
        last_followup,
        next_followup,
        recruiter_contact,
        current_stage,
        interview_date,
        interview_time,
        interview_round,
        outcome,
        reapply_eligible_date,
        key_requirements,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
    `;

    let inserted = 0;
    for (const item of jobsData) {
      const rawReqs = item['Key Requirements'] || item.key_requirements;
      const reqs = Array.isArray(rawReqs)
        ? rawReqs.map((r) => String(r).trim()).filter(Boolean)
        : [];
      const values = [
        item['Company'] || item.company,
        item['City'] || item.city || null,
        item['Company Type'] || item.company_type || null,
        item['Role / Job Title'] || item.role_title || null,
        item['Job ID'] || item.job_id || null,
        item['Career Page URL'] || item.career_page_url || null,
        item['Job Posting URL'] || item.job_posting_url || null,
        item['Source / Referral'] || item.source_referral || null,
        item['Application Status'] || item.application_status || 'To Apply',
        item['Priority'] || item.priority || 'Medium',
        item['Last Date of Application'] || item.application_deadline || null,
        item['Date Applied'] || item.date_applied || null,
        item['Last Follow-up'] || item.last_followup || null,
        item['Next Follow-up'] || item.next_followup || null,
        item['Recruiter / Contact'] || item.recruiter_contact || null,
        item['Current Stage'] || item.current_stage || 'Not Started',
        item['Interview Date'] || item.interview_date || null,
        item['Interview Time'] || item.interview_time || null,
        item['Interview Round'] || item.interview_round || null,
        item['Outcome'] || item.outcome || null,
        item['Reapply Eligible Date'] || item.reapply_eligible_date || null,
        JSON.stringify(reqs),
        item['Notes'] || item.notes || null,
      ];

      await client.query(insertQuery, values);
      inserted++;
      if (inserted % 25 === 0 || inserted === jobsData.length) {
        console.log(`Inserted ${inserted}/${jobsData.length} records...`);
      }
    }

    await client.query('COMMIT');
    console.log(`Seeding complete: successfully inserted ${inserted} records into jobs table.`);

  } catch (err) {
    if (client) {
      await client.query('ROLLBACK');
    }
    console.error('Error during database seeding:', err);
    process.exit(1);
  } finally {
    if (client) {
      client.release();
    }
    await pool.end();
  }
}

seed();
