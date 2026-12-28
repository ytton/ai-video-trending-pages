-- Cloudflare D1 (SQLite) 极简点击与点赞表
-- 绑定名固定为: DB
CREATE TABLE IF NOT EXISTS events (
  film_id TEXT NOT NULL,
  day TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('open', 'click', 'vote')),
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (film_id, day, action, visitor_hash)
);

CREATE INDEX IF NOT EXISTS idx_events_day ON events(day);
CREATE INDEX IF NOT EXISTS idx_events_film ON events(film_id);

-- 站内极简反馈 / 顺手推片表
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'suggest' CHECK (kind IN ('suggest', 'bug', 'submit')),
  content TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  page_url TEXT NOT NULL DEFAULT '',
  visitor_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at DESC);
