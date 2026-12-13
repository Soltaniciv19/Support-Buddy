import hashlib
import json
import math
import os
import re
from collections import Counter
from pathlib import Path

from qdrant_client import QdrantClient, models

POLICIES = json.loads(Path(__file__).with_name("policies.json").read_text())
COLLECTION = "policy_" + hashlib.sha256(json.dumps(POLICIES).encode()).hexdigest()[:12]


def vector(text: str) -> list[float]:
    # Normalize term frequency so long articles do not dominate short ones.
    counts = Counter(re.findall(r"[a-z0-9]{3,}", text.lower()))
    values = [0.0] * 2048
    for word, count in counts.items():
        index = int.from_bytes(
            hashlib.blake2s(word.rstrip("s").encode(), digest_size=4).digest()
        ) % len(values)
        values[index] += math.sqrt(count)
    return values


class Policies:
    def __init__(self):
        url = os.getenv("QDRANT_URL")
        self.client = (
            QdrantClient(url=url, timeout=8) if url else QdrantClient(":memory:")
        )
        if not self.client.collection_exists(COLLECTION):
            self.client.create_collection(
                COLLECTION,
                vectors_config=models.VectorParams(
                    size=2048, distance=models.Distance.COSINE
                ),
            )
        self.client.upsert(
            COLLECTION,
            [
                models.PointStruct(
                    id=i, vector=vector(p["title"] + " " + p["body"]), payload=p
                )
                for i, p in enumerate(POLICIES)
            ],
            wait=True,
        )

    def search(self, query: str):
        hits = self.client.query_points(
            COLLECTION, query=vector(query), limit=2, score_threshold=0.025
        ).points
        return [hit.payload for hit in hits]
