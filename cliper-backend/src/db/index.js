import mysql from 'mysql2/promise'

let pool = null

export async function initDb() {
  pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'cliper',
    waitForConnections: true,
    connectionLimit: 10,
    timezone: '+07:00',
  })

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS jobs (
      id VARCHAR(36) PRIMARY KEY,
      type ENUM('youtube','upload') NOT NULL,
      source_url TEXT,
      original_filename VARCHAR(255),
      transcription_engine VARCHAR(20) DEFAULT 'openai',
      status ENUM('pending','downloading','extracting','transcribing','analyzing','rendering','complete','failed')
        NOT NULL DEFAULT 'pending',
      error_message TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS clips (
      id INT AUTO_INCREMENT PRIMARY KEY,
      job_id VARCHAR(36) NOT NULL,
      clip_index INT NOT NULL,
      start_time VARCHAR(10) NOT NULL,
      end_time VARCHAR(10) NOT NULL,
      headline TEXT NOT NULL,
      score DECIMAL(3,1) DEFAULT NULL,
      reason TEXT DEFAULT NULL,
      video_path TEXT,
      thumbnail_path TEXT,
      subtitle_path TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
    )
  `)

  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN score DECIMAL(3,1) DEFAULT NULL AFTER headline`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN reason TEXT DEFAULT NULL AFTER score`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN youtube_title VARCHAR(255) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN youtube_description TEXT DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN tiktok_caption TEXT DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN recommended_cover_time VARCHAR(255) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN cta_text TEXT DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN aspect_ratio VARCHAR(10) DEFAULT '9:16'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN clip_count INT DEFAULT 5`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN use_subtitle TINYINT(1) DEFAULT 1`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN deepseek_model VARCHAR(50) DEFAULT 'deepseek-v4-flash'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN target_duration VARCHAR(20) DEFAULT '30-60s'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN video_quality VARCHAR(10) DEFAULT '720p'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN subtitle_style VARCHAR(50) DEFAULT 'tiktok-yellow'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN thumbnail_style VARCHAR(50) DEFAULT 'glass-dark'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN user_prompt TEXT DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN reframe_mode VARCHAR(20) DEFAULT 'blur'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN use_scene_cut TINYINT(1) DEFAULT 1`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN transcription_engine VARCHAR(20) DEFAULT 'openai'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN use_cover_intro TINYINT(1) DEFAULT 0`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN cover_intro_duration INT DEFAULT 3`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN tts_engine VARCHAR(20) DEFAULT 'edge'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN tts_gender VARCHAR(10) DEFAULT 'male'`)
  } catch {}

  // === AUTO-UPLOAD SCHEMA ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS user_tokens (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_session_id VARCHAR(100) NOT NULL,
      google_refresh_token TEXT DEFAULT NULL,
      tiktok_refresh_token TEXT DEFAULT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_session (user_session_id)
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS app_credentials (
      id INT AUTO_INCREMENT PRIMARY KEY,
      platform VARCHAR(20) NOT NULL UNIQUE,
      client_id TEXT NOT NULL,
      client_secret TEXT NOT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN youtube_upload_status ENUM('idle','processing','success','failed') DEFAULT 'idle'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN tiktok_upload_status ENUM('idle','processing','success','failed') DEFAULT 'idle'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN youtube_video_id_callback VARCHAR(100) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE clips ADD COLUMN tiktok_video_id_callback VARCHAR(100) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs MODIFY COLUMN type ENUM('youtube','upload','essay') NOT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs MODIFY COLUMN status ENUM('pending','downloading','extracting','transcribing','analyzing','rendering','complete','failed','generating_script','generating_images') NOT NULL DEFAULT 'pending'`)
  } catch {}

  // === PHASE 1: WORKSPACE / BRAND ECOSYSTEM SCHEMA ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS brands (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      brand_type ENUM('content','store','hybrid') NOT NULL DEFAULT 'content',
      niche VARCHAR(150) DEFAULT NULL,
      persona_description TEXT DEFAULT NULL,
      tone_of_voice VARCHAR(100) DEFAULT 'informatif',
      logo_path TEXT DEFAULT NULL,
      default_cta TEXT DEFAULT NULL,
      default_subtitle_style VARCHAR(50) DEFAULT 'tiktok-yellow',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS brand_accounts (
      id VARCHAR(36) PRIMARY KEY,
      brand_id VARCHAR(36) NOT NULL,
      platform VARCHAR(30) NOT NULL,
      account_name VARCHAR(150) NOT NULL,
      account_handle VARCHAR(150) DEFAULT NULL,
      account_type ENUM('social','marketplace') NOT NULL DEFAULT 'social',
      encrypted_access_token TEXT DEFAULT NULL,
      encrypted_refresh_token TEXT DEFAULT NULL,
      token_expires_at DATETIME DEFAULT NULL,
      metadata_json JSON DEFAULT NULL,
      status ENUM('connected','disconnected','manual','expired') NOT NULL DEFAULT 'manual',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS brand_products (
      id VARCHAR(36) PRIMARY KEY,
      brand_id VARCHAR(36) NOT NULL,
      name VARCHAR(200) NOT NULL,
      description TEXT DEFAULT NULL,
      price DECIMAL(15,2) DEFAULT NULL,
      promo_price DECIMAL(15,2) DEFAULT NULL,
      product_url TEXT DEFAULT NULL,
      affiliate_url TEXT DEFAULT NULL,
      marketplace VARCHAR(50) DEFAULT 'shopee',
      assets_json JSON DEFAULT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
    )
  `)

  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN brand_id VARCHAR(36) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN product_id VARCHAR(36) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`CREATE INDEX idx_jobs_brand_id ON jobs (brand_id)`)
  } catch {}

  // === PHASE 2 (SPRINT 2.1): STYLE LIBRARY & ENGINE CONFIGS SCHEMA ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS video_styles (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      category ENUM('affiliate','shorts','youtube_long','explainer','listicle','ugc','carousel') NOT NULL DEFAULT 'shorts',
      description TEXT DEFAULT NULL,
      aspect_ratio VARCHAR(10) NOT NULL DEFAULT '9:16',
      duration_preset VARCHAR(20) NOT NULL DEFAULT '30-60s',
      render_mode ENUM('scene_based','turnkey_full_video') NOT NULL DEFAULT 'scene_based',
      default_engine VARCHAR(50) NOT NULL DEFAULT 'local_ffmpeg',
      default_model VARCHAR(150) DEFAULT NULL,
      supported_engines_json JSON DEFAULT NULL,
      script_prompt_template TEXT DEFAULT NULL,
      visual_prompt_style TEXT DEFAULT NULL,
      engine_config_json JSON DEFAULT NULL,
      preview_video_path TEXT DEFAULT NULL,
      preview_thumbnail_path TEXT DEFAULT NULL,
      is_system TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS video_engine_configs (
      provider VARCHAR(50) PRIMARY KEY,
      display_name VARCHAR(100) NOT NULL,
      encrypted_api_key TEXT DEFAULT NULL,
      base_url VARCHAR(255) DEFAULT NULL,
      default_model VARCHAR(150) DEFAULT NULL,
      extra_config_json JSON DEFAULT NULL,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  // === PHASE 2 (SPRINT 2.2): AI VIDEO STUDIO & STORYBOARD SCHEMA ===
  try {
    await pool.execute(`ALTER TABLE jobs MODIFY COLUMN type ENUM('youtube','upload','essay','studio') NOT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs MODIFY COLUMN status ENUM('pending','downloading','extracting','transcribing','analyzing','generating_script','draft_storyboard','generating_images','rendering','complete','failed') NOT NULL DEFAULT 'pending'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN style_id VARCHAR(64) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN engine_provider VARCHAR(50) DEFAULT 'local_ffmpeg'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN engine_model VARCHAR(150) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN render_mode VARCHAR(30) DEFAULT 'scene_based'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN duration_preset VARCHAR(20) DEFAULT '30-60s'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN use_native_audio TINYINT(1) DEFAULT 0`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN studio_title VARCHAR(255) DEFAULT NULL`)
  } catch {}

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS studio_scenes (
      id VARCHAR(36) PRIMARY KEY,
      job_id VARCHAR(36) NOT NULL,
      scene_index INT NOT NULL,
      headline_overlay VARCHAR(255) DEFAULT NULL,
      narration_text TEXT NOT NULL,
      media_type ENUM('image','video') NOT NULL DEFAULT 'image',
      visual_source ENUM('ai_image','ai_video','product_asset','custom') NOT NULL DEFAULT 'ai_image',
      visual_prompt TEXT DEFAULT NULL,
      motion_prompt VARCHAR(255) DEFAULT NULL,
      product_asset_id VARCHAR(64) DEFAULT NULL,
      engine_provider VARCHAR(50) DEFAULT NULL,
      engine_model VARCHAR(150) DEFAULT NULL,
      external_job_id VARCHAR(150) DEFAULT NULL,
      asset_path TEXT DEFAULT NULL,
      duration_sec DECIMAL(6,2) DEFAULT 5.00,
      status ENUM('draft','generating','ready','failed') NOT NULL DEFAULT 'draft',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
      INDEX idx_studio_scenes_job (job_id, scene_index)
    )
  `)

  // === PHASE 2 (SPRINT 2.3): IMAGE / CAROUSEL & NARRATIVE POST STUDIO ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS content_posts (
      id VARCHAR(36) PRIMARY KEY,
      brand_id VARCHAR(36) DEFAULT NULL,
      product_id VARCHAR(36) DEFAULT NULL,
      source_job_id VARCHAR(36) DEFAULT NULL,
      title VARCHAR(255) NOT NULL,
      prompt TEXT NOT NULL,
      format ENUM('single_image','carousel') NOT NULL DEFAULT 'carousel',
      aspect_ratio VARCHAR(10) NOT NULL DEFAULT '4:5',
      design_theme VARCHAR(40) NOT NULL DEFAULT 'edu_dark',
      slide_count INT NOT NULL DEFAULT 5,
      slides_json JSON DEFAULT NULL,
      captions_json JSON DEFAULT NULL,
      status ENUM('draft','rendering','complete','failed') NOT NULL DEFAULT 'draft',
      error_message TEXT DEFAULT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_content_posts_brand (brand_id)
    )
  `)

  // === PHASE 3: MULTI-ASSET INPUT & UNIVERSAL ASSET LIBRARY SCHEMA ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS assets (
      id VARCHAR(36) PRIMARY KEY,
      brand_id VARCHAR(36) DEFAULT NULL,
      job_id VARCHAR(36) DEFAULT NULL,
      post_id VARCHAR(36) DEFAULT NULL,
      type ENUM('image','pdf','text','video','audio') NOT NULL,
      original_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(100) DEFAULT NULL,
      file_size BIGINT NOT NULL DEFAULT 0,
      file_path TEXT NOT NULL,
      thumbnail_path TEXT DEFAULT NULL,
      extracted_text LONGTEXT DEFAULT NULL,
      extracted_pages_json JSON DEFAULT NULL,
      duration_sec DECIMAL(8,2) DEFAULT NULL,
      metadata_json JSON DEFAULT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_assets_brand (brand_id),
      INDEX idx_assets_type (type)
    )
  `)

  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN attached_asset_ids_json JSON DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE content_posts ADD COLUMN attached_asset_ids_json JSON DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE studio_scenes MODIFY COLUMN visual_source ENUM('ai_image','ai_video','product_asset','workspace_asset','stock_media','custom') NOT NULL DEFAULT 'ai_image'`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE studio_scenes ADD COLUMN workspace_asset_id VARCHAR(64) DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE studio_scenes ADD COLUMN asset_page_index INT DEFAULT NULL`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE studio_scenes ADD COLUMN trim_start_sec DECIMAL(8,2) DEFAULT 0.00`)
  } catch {}
  try {
    await pool.execute(`ALTER TABLE studio_scenes ADD COLUMN stock_media_url TEXT DEFAULT NULL`)
  } catch {}

  // === PHASE 5: OMNICHANNEL AUTO-POSTING, ANTI-SHADOWBAN & SCHEDULER SCHEMA ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS publish_schedules (
      id VARCHAR(36) PRIMARY KEY,
      brand_id VARCHAR(36) DEFAULT NULL,
      content_type ENUM('clip','post') NOT NULL DEFAULT 'clip',
      clip_id INT DEFAULT NULL,
      post_id VARCHAR(36) DEFAULT NULL,
      brand_account_id VARCHAR(36) DEFAULT NULL,
      platform VARCHAR(30) NOT NULL,
      publisher_channel ENUM('direct_api','meta_api','aggregator','webhook','assisted_pack') NOT NULL DEFAULT 'direct_api',
      title VARCHAR(255) DEFAULT NULL,
      caption TEXT DEFAULT NULL,
      product_link TEXT DEFAULT NULL,
      privacy_status VARCHAR(20) NOT NULL DEFAULT 'public',
      use_hash_variation TINYINT(1) NOT NULL DEFAULT 0,
      variant_media_path TEXT DEFAULT NULL,
      scheduled_at DATETIME NOT NULL,
      status ENUM('scheduled','processing','published','assisted_ready','failed','cancelled') NOT NULL DEFAULT 'scheduled',
      retry_count INT NOT NULL DEFAULT 0,
      max_retries INT NOT NULL DEFAULT 3,
      error_log TEXT DEFAULT NULL,
      published_url TEXT DEFAULT NULL,
      external_post_id VARCHAR(150) DEFAULT NULL,
      metadata_json JSON DEFAULT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_pub_sched_due (status, scheduled_at),
      INDEX idx_pub_sched_brand (brand_id, scheduled_at)
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS publisher_integrations (
      provider VARCHAR(50) PRIMARY KEY,
      display_name VARCHAR(120) NOT NULL,
      encrypted_api_key TEXT DEFAULT NULL,
      endpoint_url TEXT DEFAULT NULL,
      extra_config_json JSON DEFAULT NULL,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  // === VOICE SAMPLE LIBRARY & AI VOICE CLONING SCHEMA ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS voice_profiles (
      id VARCHAR(36) PRIMARY KEY,
      brand_id VARCHAR(36) DEFAULT NULL,
      brand_account_id VARCHAR(36) DEFAULT NULL,
      name VARCHAR(120) NOT NULL,
      description TEXT DEFAULT NULL,
      gender ENUM('male','female','neutral') NOT NULL DEFAULT 'neutral',
      language VARCHAR(15) NOT NULL DEFAULT 'id',
      provider VARCHAR(30) NOT NULL DEFAULT 'fal',
      model_id VARCHAR(120) NOT NULL DEFAULT 'fal-ai/minimax/speech-02-hd',
      cleaned_sample_path TEXT NOT NULL,
      sample_duration_sec DECIMAL(8,2) DEFAULT NULL,
      reference_text TEXT DEFAULT NULL,
      provider_voice_ids_json JSON DEFAULT NULL,
      settings_json JSON DEFAULT NULL,
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      consent_confirmed TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_voice_profiles_brand (brand_id, brand_account_id)
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS voice_provider_configs (
      provider VARCHAR(50) PRIMARY KEY,
      display_name VARCHAR(120) NOT NULL,
      encrypted_api_key TEXT DEFAULT NULL,
      base_url TEXT DEFAULT NULL,
      default_model VARCHAR(120) DEFAULT NULL,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  try {
    await pool.execute(`ALTER TABLE jobs ADD COLUMN voice_profile_id VARCHAR(36) DEFAULT NULL`)
  } catch {}

  // === AUTH: USERS & SESSIONS ===
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      email VARCHAR(190) NOT NULL,
      name VARCHAR(150) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('admin','user') NOT NULL DEFAULT 'user',
      status ENUM('active','disabled') NOT NULL DEFAULT 'active',
      last_login_at DATETIME DEFAULT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_users_email (email)
    )
  `)

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      expires_at DATETIME NOT NULL,
      user_agent VARCHAR(255) DEFAULT NULL,
      ip VARCHAR(64) DEFAULT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_sessions_user (user_id),
      INDEX idx_sessions_expiry (expires_at),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `)

  // === MULTI-USER OWNERSHIP COLUMNS ===
  for (const table of ['brands', 'jobs', 'content_posts', 'assets', 'publish_schedules', 'voice_profiles', 'video_styles', 'user_tokens']) {
    try {
      await pool.execute(`ALTER TABLE ${table} ADD COLUMN user_id VARCHAR(36) DEFAULT NULL`)
    } catch {}
    try {
      await pool.execute(`CREATE INDEX idx_${table}_user ON ${table} (user_id)`)
    } catch {}
  }

  // Per-user provider configs: primary key becomes (user_id, provider).
  for (const table of ['video_engine_configs', 'publisher_integrations', 'voice_provider_configs']) {
    try {
      await pool.execute(`ALTER TABLE ${table} ADD COLUMN user_id VARCHAR(36) NOT NULL DEFAULT '__legacy__'`)
    } catch {}
    try {
      await pool.execute(`ALTER TABLE ${table} DROP PRIMARY KEY`)
    } catch {}
    try {
      await pool.execute(`ALTER TABLE ${table} ADD PRIMARY KEY (user_id, provider)`)
    } catch {}
    try {
      await pool.execute(`CREATE INDEX idx_${table}_user ON ${table} (user_id)`)
    } catch {}
  }

  console.log('[DB] MySQL siap')
  return pool
}

export function getDb() {
  if (!pool) throw new Error('Database not initialized')
  return pool
}
