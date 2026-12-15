# RAG folder, what belongs here

Curated general safety guidance and the code that retrieves it with citations.

- `knowledge/*.md` is the knowledge base. One topic per file, source metadata at the top of every file, guidance summarised in our own words. Add a file here only with a named public source. Never paste live hazard data here, live data belongs in `backend/services/`.
- `chunker.py` splits each file into section chunks that keep title, topic and source metadata for citation.
- `retriever.py` ranks chunks with TF-IDF cosine similarity in plain Python. Scores are returned with every chunk, so retrieval is inspectable in tests and in the UI.

Honesty rules: retrieved guidance is general information, not live hazard data, and the disclaimer travels with every chunk. No LLM is required. If an LLM is added later through the environment variable in `backend/config.py`, it may only rephrase cited chunks, never invent places, hazard levels or sources.
