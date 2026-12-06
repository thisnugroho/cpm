-- Optional user-given title. Shared by every row with the same hash (history item and its
-- pinboard copies), see `clips::set_title`.
ALTER TABLE clips ADD COLUMN title TEXT;
