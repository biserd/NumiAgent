CREATE TABLE lens_searches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  image_ticket TEXT NOT NULL UNIQUE,
  photo_ids TEXT NOT NULL,
  expires INTEGER NOT NULL,
  provider_id TEXT,
  result TEXT,
  FOREIGN KEY (user_id, item_id) REFERENCES items(user_id, id) ON DELETE CASCADE
);
CREATE INDEX lens_searches_expiring ON lens_searches(expires);

