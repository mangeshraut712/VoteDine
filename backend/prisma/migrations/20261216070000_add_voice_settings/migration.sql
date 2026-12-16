-- CreateTable
CREATE TABLE "voice_settings" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "language" TEXT NOT NULL DEFAULT 'en-US',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.7,
    "auto_submit" BOOLEAN NOT NULL DEFAULT false,
    "wake_word" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "voice_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "voice_settings_user_id_key" ON "voice_settings"("user_id");

-- AddForeignKey
ALTER TABLE "voice_settings" ADD CONSTRAINT "voice_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
