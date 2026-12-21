-- שלב 4: תמונות רקע שמנהלים מעלים מתוך האתר.
-- uploaded_by = מי העלה (NULL = תמונה מובנית שנטענה דרך seedAssets).
-- אם המשתמש נמחק, התמונה נשארת זמינה וההפניה מתאפסת.
ALTER TABLE assets
    ADD COLUMN uploaded_by INT NULL DEFAULT NULL,
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD CONSTRAINT fk_assets_uploaded_by
        FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL;
