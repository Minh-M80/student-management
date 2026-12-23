-- Indexes for frequent list and history queries.
-- Apply once to an existing database; skip if these indexes already exist.
ALTER TABLE products
  ADD INDEX idx_products_createdate (CreateDate),
  ADD INDEX idx_products_type_createdate (ProductType, CreateDate);

ALTER TABLE chat_messages
  ADD INDEX idx_chat_messages_session_id (session_id, id);
