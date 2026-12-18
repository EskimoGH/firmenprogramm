CREATE TABLE "IncomingGoodsReceipt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auctionPositionId" TEXT NOT NULL,
    "receivedAt" DATETIME NOT NULL,
    "weighSlipNumber" TEXT,
    "quantity" REAL NOT NULL,
    "metalShare" REAL,
    "note" TEXT,
    "documentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "IncomingGoodsReceipt_auctionPositionId_fkey"
      FOREIGN KEY ("auctionPositionId") REFERENCES "AuctionPosition" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IncomingGoodsReceipt_documentId_fkey"
      FOREIGN KEY ("documentId") REFERENCES "ProjectDocument" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "IncomingGoodsReceipt_documentId_key" ON "IncomingGoodsReceipt"("documentId");
CREATE INDEX "IncomingGoodsReceipt_auctionPositionId_idx" ON "IncomingGoodsReceipt"("auctionPositionId");
