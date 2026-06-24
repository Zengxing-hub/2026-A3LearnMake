import os
os.environ["HF_ENDPOINT"] = "https://hf-mirror.com"
os.environ["HF_HUB_DISABLE_SSL_VERIFY"] = "1"

from langchain_community.document_loaders import DirectoryLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from app.core.config import settings


class RAGService:
    def __init__(self):
        self.embeddings = HuggingFaceEmbeddings(
            model_name="BAAI/bge-small-zh-v1.5",
            cache_folder="./data/embeddings",
            model_kwargs={"device": "cpu"},
        )
        self.vectorstore = None
        self.persist_dir = settings.CHROMA_PERSIST_DIR
        self.kb_dir = "./knowledge_base"
        self._init_vectorstore()

    def _init_vectorstore(self):
        os.makedirs(self.persist_dir, exist_ok=True)
        if os.path.exists(os.path.join(self.persist_dir, "chroma.sqlite3")):
            try:
                self.vectorstore = Chroma(
                    persist_directory=self.persist_dir,
                    embedding_function=self.embeddings,
                )
            except Exception:
                self._build_index()
        else:
            self._build_index()

    def _build_index(self):
        if not os.path.exists(self.kb_dir):
            return
        md_files = []
        for root, _, files in os.walk(self.kb_dir):
            for f in files:
                if f.endswith((".md", ".txt")):
                    md_files.append(os.path.join(root, f))
        if not md_files:
            return
        loader = DirectoryLoader(
            self.kb_dir, glob="**/*.md",
            loader_cls=TextLoader,
            loader_kwargs={"encoding": "utf-8"},
        )
        try:
            docs = loader.load()
        except Exception:
            return
        if not docs:
            return
        splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
        chunks = splitter.split_documents(docs)
        self.vectorstore = Chroma.from_documents(
            chunks, self.embeddings, persist_directory=self.persist_dir,
        )

    async def retrieve(self, query: str, k: int = 3) -> list[str]:
        if not self.vectorstore:
            return []
        results = self.vectorstore.similarity_search(query, k=k)
        return [doc.page_content for doc in results]

    def rebuild(self):
        import shutil
        if os.path.exists(self.persist_dir):
            shutil.rmtree(self.persist_dir)
        self._build_index()


rag_service = RAGService()
