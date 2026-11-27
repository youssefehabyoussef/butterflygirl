-- Extend collaboration records to support multiple platforms and explicit covers.
ALTER TABLE collaborations ADD COLUMN platform TEXT NOT NULL DEFAULT 'youtube';
ALTER TABLE collaborations ADD COLUMN video_url TEXT NOT NULL DEFAULT '';
ALTER TABLE collaborations ADD COLUMN thumbnail_url TEXT NOT NULL DEFAULT '';

UPDATE collaborations
SET video_url = 'https://www.youtube.com/watch?v=' || video_id,
    thumbnail_url = 'https://i.ytimg.com/vi/' || video_id || '/hqdefault.jpg'
WHERE video_url = '' OR thumbnail_url = '';

-- Collaboration additions/deletions are staged until one Full Access account approves.
CREATE TABLE IF NOT EXISTS collaboration_requests (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL CHECK(action IN ('create', 'delete', 'update')),
  target_id TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  requested_by TEXT NOT NULL DEFAULT '',
  requester_name TEXT NOT NULL DEFAULT '',
  requester_role TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewer_name TEXT,
  reviewer_role TEXT,
  reviewed_at TEXT,
  failure_reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_collaboration_requests_status_created
  ON collaboration_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_collaboration_requests_target
  ON collaboration_requests(target_id, action, status);

-- Developer-managed site-level access revocation; Discord role removal remains the
-- authoritative way for Admin/Co-Owner to revoke Webmaster membership.
CREATE TABLE IF NOT EXISTS access_revocations (
  user_id TEXT PRIMARY KEY,
  reason TEXT NOT NULL DEFAULT '',
  revoked_by TEXT NOT NULL DEFAULT '',
  revoked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Keep a minimal account directory for Developer review without exposing OAuth tokens.
CREATE TABLE IF NOT EXISTS team_members (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL DEFAULT '',
  last_role TEXT NOT NULL DEFAULT '',
  last_seen TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
