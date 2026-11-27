import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import type { ChatSession } from "$lib/types/chat";
import { KnowledgeStore } from "./knowledgeStore.svelte";
import { newSessionId, type ChatSessionsState } from "./chatSessionsState.svelte";

// A project groups conversations (ChatSession.projectId), knowledge files and instructions.
export interface Project {
    id: string;
    name: string;
    createdAt: number;
    // Appended to the system prompt for the project's conversations.
    instructions: string;
    // Also send the global knowledge (after the project's own files).
    useGlobalKnowledge: boolean;
}

const keyProjects = "maichat.projects";
const zipFormat = "mai-chat-project";

interface ProjectManifest {
    format: typeof zipFormat;
    version: 1;
    name: string;
    instructions: string;
    useGlobalKnowledge: boolean;
    exportedAt: string;
}

export class ProjectsState {
    projects: Project[] = $state([]);
    private stores = new Map<string, KnowledgeStore>();

    constructor(private sessions: ChatSessionsState) { }

    load(): void {
        try {
            const parsed = JSON.parse(localStorage.getItem(keyProjects) ?? "[]");
            this.projects = Array.isArray(parsed) ? parsed : [];
        } catch {
            this.projects = [];
        }
    }

    private save(): void {
        localStorage.setItem(keyProjects, JSON.stringify(this.projects));
    }

    get(id: string | undefined): Project | undefined {
        return id ? this.projects.find((p) => p.id === id) : undefined;
    }

    // Knowledge files of a project (loaded lazily, cached).
    knowledge(id: string): KnowledgeStore {
        let store = this.stores.get(id);
        if (!store) {
            store = new KnowledgeStore(id);
            this.stores.set(id, store);
            void store.load();
        }
        return store;
    }

    private uniqueName(base: string): string {
        const names = new Set(this.projects.map((p) => p.name));
        if (!names.has(base)) return base;
        let n = 2;
        while (names.has(`${base} (${n})`)) n++;
        return `${base} (${n})`;
    }

    create(name: string): Project {
        const project: Project = {
            id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: this.uniqueName(name.trim() || "Project"),
            createdAt: Date.now(),
            instructions: "",
            useGlobalKnowledge: true,
        };
        this.projects = [project, ...this.projects];
        this.save();
        return project;
    }

    update(id: string, patch: Partial<Omit<Project, "id" | "createdAt">>): void {
        this.projects = this.projects.map((p) => (p.id === id ? { ...p, ...patch } : p));
        this.save();
    }

    // Irreversible: removes the project, its conversations and its stored files.
    async delete(id: string): Promise<void> {
        await this.knowledge(id).destroy();
        this.stores.delete(id);
        this.sessions.deleteProjectSessions(id);
        this.projects = this.projects.filter((p) => p.id !== id);
        this.save();
    }

    // ZIP: project.json + conversations/<id>.json + files/<path> (uploads and the linked
    // folder's current content).
    async exportZip(id: string): Promise<{ blob: Blob; fileName: string }> {
        const project = this.get(id);
        if (!project) throw new Error(`Unknown project ${id}`);

        const manifest: ProjectManifest = {
            format: zipFormat,
            version: 1,
            name: project.name,
            instructions: project.instructions,
            useGlobalKnowledge: project.useGlobalKnowledge,
            exportedAt: new Date().toISOString(),
        };
        const entries: Zippable = { "project.json": strToU8(JSON.stringify(manifest, null, 2)) };

        for (const session of this.sessions.sessions.filter((s) => s.projectId === id)) {
            const { projectId: _p, ...data } = $state.snapshot(session) as ChatSession;
            entries[`conversations/${session.id}.json`] = strToU8(JSON.stringify(data, null, 2));
        }

        const store = this.knowledge(id);
        await store.load();
        for (const entry of store.files) {
            const file = await store.readEntry(entry);
            if (file) entries[`files/${entry.path}`] = new Uint8Array(await file.arrayBuffer());
        }

        const zipped = zipSync(entries, { level: 6 });
        const slug = project.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "project";
        return { blob: new Blob([zipped as Uint8Array<ArrayBuffer>], { type: "application/zip" }), fileName: `${slug}.zip` };
    }

    // Creates a new project from a ZIP made by exportZip. Conversations get new ids; a linked
    // folder comes back as uploaded files.
    async importZip(file: File): Promise<Project> {
        const unzipped = unzipSync(new Uint8Array(await file.arrayBuffer()));
        const manifestBytes = unzipped["project.json"];
        if (!manifestBytes) throw new Error("project.json missing");
        const manifest = JSON.parse(strFromU8(manifestBytes)) as ProjectManifest;
        if (manifest.format !== zipFormat) throw new Error("Not a MAI Chat project");

        const project = this.create(manifest.name);
        this.update(project.id, {
            instructions: manifest.instructions ?? "",
            useGlobalKnowledge: manifest.useGlobalKnowledge ?? true,
        });

        const files: { path: string; file: File }[] = [];
        const sessions: ChatSession[] = [];
        for (const [path, bytes] of Object.entries(unzipped)) {
            if (path.endsWith("/")) continue;
            if (path.startsWith("files/")) {
                const rel = path.slice("files/".length);
                files.push({ path: rel, file: new File([bytes as Uint8Array<ArrayBuffer>], rel.split("/").pop() ?? rel) });
            } else if (path.startsWith("conversations/") && path.endsWith(".json")) {
                const data = JSON.parse(strFromU8(bytes)) as ChatSession;
                sessions.push({ ...data, id: newSessionId(), projectId: project.id });
            }
        }

        await this.knowledge(project.id).addFiles(files);
        this.sessions.addSessions(sessions.sort((a, b) => b.createdAt - a.createdAt));
        return this.get(project.id)!;
    }
}
