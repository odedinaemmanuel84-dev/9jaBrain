// --- CONFIGURATION ---
const BACKEND_URL = "https://nineja-ai-backend-5.onrender.com";
const SUPABASE_URL = "https://fkizxpuzwuerryoguyyu.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZraXp4cHV6d3VlcnJ5b2d1eXl1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc2NTM4NjIsImV4cCI6MjA5MzIyOTg2Mn0.P7plmQphMbXqvF84qIE4iJNJO51wvSUuhWnbXL-frTA";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let chatHistory = [];
let currentlyEditingId = null;
let selectedImageBase64 = null;
let selectedImageMime = null;

let selectedDocumentFile = null;
let selectedDocumentText = null;
let selectedDocumentName = null;

let isRegenerating = false;

const ui = {
    input: document.getElementById('userInput'),
    display: document.getElementById('chatDisplay'),
    think: document.getElementById('thinkingIndicator'),
    micBtn: document.getElementById("micBtn"),
    voiceBtn: document.getElementById("voiceBtn"),
    send: document.getElementById('sendBtn'),
    pfp: document.getElementById('userImg'),
    sidebar: document.getElementById('sidebar'),
    logout: document.getElementById('logoutBtn'),
    welcome: document.getElementById('welcomeScreen'),
    userName: document.getElementById('userName'),
    fileInput: document.getElementById('imageUpload'),
    previewContainer: document.getElementById('imagePreviewContainer'),
    previewImg: document.getElementById('imagePreview'),
    removeImg: document.getElementById('removeImgBtn'),
documentPreview: document.getElementById('documentPreviewContainer'),
documentName: document.getElementById('documentPreviewName'),
documentSize: document.getElementById('documentPreviewSize')
};

ui.input.addEventListener("input", autoResize);

function autoResize() {

    ui.input.style.height = "24px";

    ui.input.style.height =
        Math.min(ui.input.scrollHeight, 180) + "px";

    ui.input.style.overflowY =
        ui.input.scrollHeight > 180
            ? "auto"
            : "hidden";

    }

// --- 1. INITIALIZATION ---
async function init() {
    try {
        const { data: { user } } = await sb.auth.getUser();

        if (!user) {
            window.location.href = "auth.html";
            return;
        }

        if (user.user_metadata?.avatar_url && ui.pfp) {
            ui.pfp.src = user.user_metadata.avatar_url;
        }

        const name = user.user_metadata?.first_name || "Oga";

        if (ui.userName) {
            ui.userName.innerText = name;
        }

        await loadSidebarHistory();

    } catch (err) {
        console.error("Initialization error:", err);
    }

    activateTriggers();
    toggleButtons();
}

// --- 2. ACTIVATION & BUTTON LOGIC ---
function toggleButtons() {

    if (!ui.input || !ui.voiceBtn || !ui.micBtn || !ui.send) return;

    const hasText = ui.input.value.trim() !== "";
    const hasImage = selectedImageBase64 !== null;
    const hasDocument = selectedDocumentText !== null;

    if (hasText || hasImage || hasDocument) {

        ui.voiceBtn.style.display = "none";
        ui.micBtn.style.display = "none";
        ui.send.style.display = "flex";

    } else {

        ui.voiceBtn.style.display = "flex";
        ui.micBtn.style.display = "flex";
        ui.send.style.display = "none";

    }
}

function activateTriggers() {

    // LOGOUT
    if (ui.logout) {
        ui.logout.onclick = async (e) => {
            e.preventDefault();

            try {
                await sb.auth.signOut();
            } catch (err) {
                console.error(err);
            }

            window.location.href = "auth.html";
        };
    }

    // SEND BUTTON
    if (ui.send) {
        ui.send.onclick = (e) => {
            e.preventDefault();
            sendMessage();
        };
    }

    // INPUT EVENTS
    if (ui.input) {

        ui.input.onkeydown = (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        };

        ui.input.oninput = toggleButtons;
    }

    // SIDEBAR
    const menuBtn = document.getElementById('menuBtn');
    const closeBtn = document.getElementById('closeSidebar');

    if (menuBtn && ui.sidebar) {
        menuBtn.onclick = () => {
            ui.sidebar.classList.add('active');
        };
    }

    if (closeBtn && ui.sidebar) {
        closeBtn.onclick = () => {
            ui.sidebar.classList.remove('active');
        };
    }

// --- CHATGPT-STYLE ATTACHMENT MENU ---

const attachmentButton = document.getElementById("attachmentButton");
const attachmentMenu = document.getElementById("attachmentMenu");

const choosePhotos = document.getElementById("choosePhotos");
const takePhoto = document.getElementById("takePhoto");
const chooseFiles = document.getElementById("chooseFiles");

const cameraUpload = document.getElementById("cameraUpload");
const documentUpload = document.getElementById("documentUpload");

// OPEN / CLOSE ATTACHMENT MENU
if (attachmentButton && attachmentMenu) {

    attachmentButton.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();

        attachmentMenu.classList.toggle("show");
    };

    document.addEventListener("click", (e) => {

        if (
            !attachmentMenu.contains(e.target) &&
            !attachmentButton.contains(e.target)
        ) {
            attachmentMenu.classList.remove("show");
        }

    });
}

// PHOTOS
if (choosePhotos && ui.fileInput) {

    choosePhotos.onclick = () => {

        attachmentMenu.classList.remove("show");

        ui.fileInput.click();
    };
}

// CAMERA
if (takePhoto && cameraUpload) {

    takePhoto.onclick = () => {

        attachmentMenu.classList.remove("show");

        cameraUpload.click();
    };
}

// FILES
if (chooseFiles && documentUpload) {

    chooseFiles.onclick = () => {

        attachmentMenu.classList.remove("show");

        documentUpload.click();
    };
}

// PROCESS SELECTED IMAGE
function processImageFile(file) {

    if (!file || !file.type.startsWith("image/")) {
        alert("Please select a valid image.");
        return;
    }

    console.log("REAL IMAGE:", file.name, file.size);

    const reader = new FileReader();

    reader.onload = (fileEvent) => {

        const dataUrl = fileEvent.target.result;

        if (!dataUrl) {
            alert("Image conversion failed");
            return;
        }

        const targetPreview = document.getElementById("imagePreview");
        const targetContainer = document.getElementById("imagePreviewContainer");

        const img = new Image();

        img.onload = () => {

            const canvas = document.createElement("canvas");

            const maxWidth = 1200;

            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height *= maxWidth / width;
                width = maxWidth;
            }

            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext("2d");

            ctx.drawImage(img, 0, 0, width, height);

            const compressedDataUrl =
                canvas.toDataURL("image/jpeg", 0.7);

            selectedImageBase64 =
                compressedDataUrl.split(",")[1];

            selectedImageMime = "image/jpeg";

            if (targetPreview && targetContainer) {

                targetPreview.src = compressedDataUrl;

                targetContainer.style.display = "flex";
            }

            toggleButtons();

        };

        img.onerror = () => {
            alert("Unable to process this image.");
        };

        img.src = dataUrl;
    };

    reader.onerror = () => {
        alert("Image failed to load.");
    };

    reader.readAsDataURL(file);
}

// GALLERY IMAGE SELECTION
if (ui.fileInput) {

    ui.fileInput.onchange = (e) => {

        const file = e.target.files[0];

        if (file) {
            processImageFile(file);
        }
    };
}

// CAMERA IMAGE SELECTION
if (cameraUpload) {

    cameraUpload.onchange = (e) => {

        const file = e.target.files[0];

        if (file) {
            processImageFile(file);
        }
    };
}

// DOCUMENT SELECTION
if (documentUpload) {

    documentUpload.onchange = async (e) => {

        const file = e.target.files[0];

        if (!file) return;

        try {

            selectedDocumentFile = file;

            // Maximum file size: 15 MB
            if (file.size > 15 * 1024 * 1024) {

                alert("This document is too large. Maximum size is 15 MB.");

                clearSelectedDocument();

                return;
            }

            if (ui.documentPreview) {

                ui.documentPreview.style.display = "flex";
            }

            if (ui.documentName) {

                ui.documentName.textContent = file.name;
            }

            if (ui.documentSize) {

                ui.documentSize.textContent =
                    (file.size / 1024).toFixed(1) + " KB";
            }

            if (attachmentMenu) {
                attachmentMenu.classList.remove("show");
            }

            toggleButtons();

            // Extract document contents
            selectedDocumentText = await extractDocumentText(file);

            if (!selectedDocumentText.trim()) {

                alert("I couldn't find readable text inside this document.");

                clearSelectedDocument();

                return;
            }

            // Limit extracted text to avoid extremely large requests
            selectedDocumentText = selectedDocumentText.substring(0, 30000);

            console.log("Document successfully processed:", file.name);

            toggleButtons();

        } catch (error) {

            console.error("Document processing error:", error);

            alert("Unable to read this document. Please try another file.");

            clearSelectedDocument();

        }
    };
}
        
    // REMOVE IMAGE    
    if (ui.removeImg) {    
    
        ui.removeImg.onclick = () => {    
    
            selectedImageBase64 = null;    
            selectedImageMime = null;    
    
            if (ui.fileInput) {    
                ui.fileInput.value = "";    
            }    
    
            if (ui.previewContainer) {    
                ui.previewContainer.style.setProperty('display', 'none', 'important');    
            }    
    
            if (ui.previewImg) {    
                ui.previewImg.src = "";    
            }    
    
            const expandingContainer = document.getElementById('expandingContainer');    
    
            if (expandingContainer) {    
                expandingContainer.style.cssText = "";    
            }    
    
            toggleButtons();    
        };    
    }    
}  

// --- DOCUMENT TEXT EXTRACTION ---

async function extractDocumentText(file) {

    const extension = file.name.split(".").pop().toLowerCase();

    // TEXT FILE
    if (extension === "txt" || extension === "csv") {

        return await file.text();
    }

    // PDF FILE
    if (extension === "pdf") {

        if (!window.pdfjsLib) {
            throw new Error("PDF reader library is missing.");
        }

        pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

        const buffer = await file.arrayBuffer();

        const pdf = await pdfjsLib.getDocument({
            data: new Uint8Array(buffer)
        }).promise;

        let fullText = "";

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {

            const page = await pdf.getPage(pageNumber);

            const content = await page.getTextContent();

            const pageText = content.items
                .map(item => item.str)
                .join(" ");

            fullText += `\n\nPage ${pageNumber}\n${pageText}`;

            if (fullText.length >= 30000) break;
        }

        return fullText;
    }

    // WORD DOCUMENT
    if (extension === "docx") {

        if (!window.mammoth) {
            throw new Error("Word reader library is missing.");
        }

        const buffer = await file.arrayBuffer();

        const result = await mammoth.extractRawText({
            arrayBuffer: buffer
        });

        return result.value;
    }

    // EXCEL DOCUMENT
    if (
        extension === "xlsx" ||
        extension === "xls"
    ) {

        if (!window.XLSX) {
            throw new Error("Excel reader library is missing.");
        }

        const buffer = await file.arrayBuffer();

        const workbook = XLSX.read(buffer, {
            type: "array"
        });

        let fullText = "";

        workbook.SheetNames.forEach(sheetName => {

            const sheet = workbook.Sheets[sheetName];

            const content = XLSX.utils.sheet_to_csv(sheet);

            fullText += `\n\nSheet: ${sheetName}\n${content}`;

        });

        return fullText;
    }

    // RTF DOCUMENT
    if (extension === "rtf") {

        const content = await file.text();

        return content
            .replace(/\\par[d]?/g, "\n")
            .replace(/\\'[0-9a-fA-F]{2}/g, "")
            .replace(/\\[a-zA-Z]+-?\d* ?/g, "")
            .replace(/[{}]/g, "")
            .trim();
    }

    throw new Error("Unsupported document format.");
}


// REMOVE SELECTED DOCUMENT
function clearSelectedDocument() {

    selectedDocumentFile = null;
    selectedDocumentText = null;
    selectedDocumentName = null;

    const documentUpload = document.getElementById("documentUpload");

    if (documentUpload) {
        documentUpload.value = "";
    }

    if (ui.documentPreview) {
        ui.documentPreview.style.display = "none";
    }

    if (ui.documentName) {
        ui.documentName.textContent = "";
    }

    if (ui.documentSize) {
        ui.documentSize.textContent = "";
    }

    toggleButtons();
}


// DOCUMENT REMOVE BUTTON
const removeDocumentBtn = document.getElementById("removeDocumentBtn");

if (removeDocumentBtn) {

    removeDocumentBtn.onclick = () => {

        clearSelectedDocument();

    };
}

// --- 3. SUGGESTION LOGIC ---
function useSuggestion(text) {

    if (!ui.input) return;

    ui.input.value = text;

    toggleButtons();

    sendMessage();
}

// --- 4. MESSAGE TRANSMISSION ---
function isNearBottom(element, threshold = 100) {
    return (
        element.scrollHeight -
        element.scrollTop -
        element.clientHeight
    ) < threshold;
}

function streamTextToBubble(element, text) {
    element.innerHTML = formatAIResponse(text);
}

async function sendMessage() {

    if (!ui.input) return;

    const text = ui.input.value.trim();

if (
    !text &&
    !selectedImageBase64 &&
    !selectedDocumentText
) return;
    
if (ui.welcome) {
        ui.welcome.style.display = 'none';
    }

    // --- EDIT MODE ---
    if (currentlyEditingId) {

        const userWrapper = document.getElementById(currentlyEditingId);

        if (userWrapper) {

            let newContent = "";

const documentHTML = selectedDocumentText
    ? `
        <div class="msg-document-container">
            <i class="fas fa-file-lines"></i>
            <span>${escapeHtml(selectedDocumentName || "Document")}</span>
        </div>
    `
    : "";

            if (selectedImageBase64) {

                newContent = `
                    <div class="msg-image-container">
                        <img src="data:${selectedImageMime};base64,${selectedImageBase64}" style="max-width:200px; border-radius:8px;">
                    </div>
                    <div class="msg-text">${escapeHtml(text)}</div>
                `;

            } else {

                newContent = `<div class="msg-text">${escapeHtml(text)}</div>`;
            }

            const bubble = userWrapper.querySelector('.user-msg-bubble');

            if (bubble) {
                bubble.innerHTML = newContent;
            }

            while (
                userWrapper.nextElementSibling &&
                userWrapper.nextElementSibling !== ui.think
            ) {
                userWrapper.nextElementSibling.remove();
            }

            const histIndex = chatHistory.findIndex(m => m.id === currentlyEditingId);

            if (histIndex !== -1) {

                let messageParts = [{ text: text }];

                if (selectedImageBase64) {
                    messageParts.push({
                        inlineData: {
                            mimeType: selectedImageMime,
                            data: selectedImageBase64
                        }
                    });
                }

                chatHistory[histIndex].parts = messageParts;

                chatHistory = chatHistory.slice(0, histIndex + 1);
            }
        }

        if (ui.think) {
            ui.display.appendChild(ui.think);
            ui.think.style.display = 'flex';
        }

        currentlyEditingId = null;

        if (ui.send) {
            ui.send.innerHTML = '<i class="fas fa-arrow-up"></i>';
        }

    } else {

        // --- NEW MESSAGE ---
         const msgId = "msg-" + Date.now();

        let displayHTML = "";

const documentHTML = selectedDocumentText
    ? `
        <div class="msg-document-container">
            <i class="fas fa-file-lines"></i>
            <span>${escapeHtml(selectedDocumentName || "Document")}</span>
        </div>
    `
    : "";

        if (selectedImageBase64) {

    displayHTML = `
        <div class="msg-image-container">
            <img src="data:${selectedImageMime};base64,${selectedImageBase64}"
                style="max-width:200px; border-radius:8px;">
        </div>

        ${documentHTML}

        <div class="msg-text">${escapeHtml(text)}</div>
    `;

} else {

    displayHTML = `
        ${documentHTML}
        <div class="msg-text">${escapeHtml(text)}</div>
    `;
}

        appendBubble('user', displayHTML, msgId);

       let messageParts = [{
    text: text || "Please analyze my attachment."
}];

if (selectedDocumentText) {

    messageParts.push({
        text:
            "\n\nAttached document: " +
            selectedDocumentName +
            "\n\n" +
            selectedDocumentText
    });
}

        if (selectedImageBase64) {

            messageParts.push({
                inlineData: {
                    mimeType: selectedImageMime,
                    data: selectedImageBase64
                }
            });
        }

        chatHistory.push({
            role: "user",
            parts: messageParts,
            id: msgId
        });

        if (ui.think) {
            ui.display.appendChild(ui.think);
            ui.think.style.display = 'flex';
        }
    }

    // SAVE BEFORE RESET
    const sendingImage = selectedImageBase64;
    const sendingMime = selectedImageMime;
    
    const sendingDocumentText = selectedDocumentText;
const sendingDocumentName = selectedDocumentName;
    
// RESET UI
    ui.input.value = "";

    ui.input.style.height = "24px";
    ui.input.style.overflowY = "hidden";
    
    selectedImageBase64 = null;
    selectedImageMime = null;

    clearSelectedDocument();
    
    if (ui.fileInput) {
        ui.fileInput.value = "";
    }

    if (ui.previewContainer) {
        ui.previewContainer.style.setProperty('display', 'none', 'important');
    }

    const expandingContainer = document.getElementById('expandingContainer');

    if (expandingContainer) {
        expandingContainer.style.cssText = "";
    }

    toggleButtons();

    if (ui.display) {
        ui.display.scrollTop = ui.display.scrollHeight;
    }

    // --- API REQUEST ---
    try {

        const { data: { user } } = await sb.auth.getUser();

        let response;

        // --- IMAGE ROUTE ---
     if (sendingImage) {

// SAVE IMAGE INSIDE CHAT HISTORY
chatHistory.push({
    role: "user",
    parts: [
        {
            text: text || "Explain this image"
        },
        {
            image: `data:${sendingMime};base64,${sendingImage}`
        }
    ]
});

const visionPayload = {
    messages: chatHistory,
    prompt: text || "Explain wetin dey inside this image in Pidgin."
};

response = await fetch(`${BACKEND_URL}/api/analyze-image`, {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json'
    },
    body: JSON.stringify(visionPayload)
});

     } else {
            
         // --- CHAT ROUTE ---
            const chatPayload = {
                messages: chatHistory.map(msg => ({
                    role: msg.role,
                    parts: msg.parts
                })),
                user_id: user?.id || null
            };

            response = await fetch(`${BACKEND_URL}/api/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(chatPayload)
            });
        }

        if (ui.think) {
            ui.think.style.display = 'none';
        }

        if (!response.ok) {

    const errorData = await response.json().catch(() => ({}));

    throw new Error(
        errorData.error || `Server status: ${response.status}`
    );
        }
  
const reader = response.body.getReader();
const decoder = new TextDecoder();

let aiReply = "";
let sseBuffer = "";
let renderPending = false;
let animationFrame = null;

const aiId = "ai-" + Date.now();

window.lastAiId = aiId;

appendBubble("ai", "", aiId);

const aiBubble = document
    .getElementById(aiId)
    .querySelector(".ai-msg-bubble");

let shouldAutoScroll = isNearBottom(ui.display);

const handleScroll = () => {
    shouldAutoScroll = isNearBottom(ui.display);
};

ui.display.addEventListener("scroll", handleScroll, {
    passive: true
});

function renderStream() {
    renderPending = false;

    aiBubble.innerHTML =
        formatAIResponse(aiReply);

    if (shouldAutoScroll) {
        ui.display.scrollTop = ui.display.scrollHeight;
    }
}

function scheduleRender() {
    if (renderPending) return;

    renderPending = true;

    animationFrame = requestAnimationFrame(renderStream);
}

function processSSELine(line) {
    line = line.trim();

    if (!line.startsWith("data: ")) return;

    const data = line.slice(6);

    if (data === "[DONE]") return;

    try {
        const json = JSON.parse(data);

        if (typeof json.token === "string" && json.token.length > 0) {
            aiReply += json.token;
            scheduleRender();
        }

    } catch (err) {
        console.error("Streaming parse error:", err);
    }
}

try {
    while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        sseBuffer += decoder.decode(value, {
            stream: true
        });

        const lines = sseBuffer.split("\n");

        sseBuffer = lines.pop() || "";

        for (const line of lines) {
            processSSELine(line);
        }
    }

    sseBuffer += decoder.decode();

    if (sseBuffer.trim()) {
        processSSELine(sseBuffer);
    }

} catch (err) {
    console.error("AI streaming error:", err);

} finally {

    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }

    renderPending = false;

    // Render the complete answer without the cursor.
    aiBubble.innerHTML = formatAIResponse(aiReply);

    if (shouldAutoScroll) {
        ui.display.scrollTop = ui.display.scrollHeight;
    }

    ui.display.removeEventListener("scroll", handleScroll);
}

  // Save to memory      

        aiBubble.innerHTML = formatAIResponse(aiReply);

// Render mathematical equations using MathJax
if (window.MathJax && window.MathJax.typesetPromise) {
    try {
        await window.MathJax.typesetPromise([aiBubble]);
    } catch (error) {
        console.error("MathJax rendering error:", error);
    }
}
        
// Preserve your existing syntax highlighting
if (window.Prism) {
    Prism.highlightAllUnder(aiBubble);
}

// Remove the typing state
aiBubble.classList.remove("typing");

// Add the AI action buttons
addAiActions(aiId);

// Save the completed response
window.lastResponse = aiReply;

chatHistory.push({
    role: "assistant",
    parts: [
        {
            text: aiReply
        }
    ]
});    

} catch (e) {

    console.error("Fetch Error:", e);

    if (ui.think) {
        ui.think.style.display = 'none';
    }

    let message = "Omo, something no work. Try again small.";

    // User has no internet
    if (!navigator.onLine) {

        message = "Omo, network wahala. Check your internet connection and try again.";

    }

    // Render server is sleeping
    else if (e.message.includes("Failed to fetch")) {

        message = "Naija AI dey wake up. Give am about 30 seconds and try again.";

    }

    // Server busy
    else if (
        e.message.includes("429") ||
        e.message.toLowerCase().includes("busy")
    ) {

        message = "Naija AI dey busy. Try again in a few seconds.";

    }

    // Show backend message if available
    else if (e.message) {

        message = e.message;

    }

    appendAiBubble(message);

    }

}

async function regenerateResponse() {

    if (!window.lastPrompt) return;

    // Remove previous AI response
    if (window.lastAiId) {
        document.getElementById(window.lastAiId)?.remove();
    }

    // Remove assistant from memory
    if (
        chatHistory.length &&
        chatHistory[chatHistory.length - 1].role === "assistant"
    ) {
        chatHistory.pop();
    }

    // Call sendMessage again using the same prompt
    ui.input.value = window.lastPrompt.text;

    if (window.lastPrompt.sendingImage) {
        selectedImageBase64 = window.lastPrompt.sendingImage;
        selectedImageMime = window.lastPrompt.sendingMime;
    }

    await sendMessage();
}

// --- 5. UI BUBBLES & TEXT PROCESSING ---

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function formatAIResponse(text) {

    if (!text) return "";

    if (!window.marked || !window.DOMPurify) {
        console.error("Markdown rendering libraries are missing.");
        return escapeHtml(text).replace(/\n/g, "<br>");
    }

    const mathExpressions = [];

    // Protect mathematical expressions.
    text = text.replace(
        /\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$/g,
        match => {
            const index = mathExpressions.push(match) - 1;
            return `MATHPLACEHOLDER${index}END`;
        }
    );

    const renderer = new marked.Renderer();

    // Remove unnecessary horizontal divider lines.
    renderer.hr = () => "";

    // Custom code blocks with copy buttons.
    renderer.code = ({ text: code, lang }) => {

        const id = "code-" + Math.random()
            .toString(36)
            .substring(2);

        const language = /^[a-zA-Z0-9_+-]+$/.test(lang || "")
            ? lang
            : "markup";

        return `
            <div class="code-block">
                <div class="code-header">
                    <span>${language.toUpperCase()}</span>

                    <button
                        class="copy-code-btn"
                        onclick="copyCode('${id}', this)">
                        <i class="far fa-copy"></i> Copy
                    </button>
                </div>

                <pre><code
                    id="${id}"
                    class="language-${language}">${escapeHtml(code)}</code></pre>
            </div>
        `;
    };

    // Markdown configuration.
    marked.setOptions({
        gfm: true,
        breaks: false,
        renderer
    });

    // Convert Markdown into HTML.
    let html = marked.parse(text);

    // Restore mathematical expressions.
    html = html.replace(
        /MATHPLACEHOLDER(\d+)END/g,
        (_, index) => mathExpressions[Number(index)] || ""
    );

    // Sanitize generated HTML.
    html = DOMPurify.sanitize(html, {
        ADD_ATTR: [
            "target",
            "rel",
            "class",
            "id",
            "onclick"
        ],
        ADD_TAGS: ["button"]
    });

    return html;
}

function escapeHtml(text) {

    if (!text) return "";

    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
                 }

function appendBubble(role, contentHTML, msgId) {

    if (!ui.display) return;

    const wrapper = document.createElement('div');
    wrapper.id = msgId;

    if (role === 'user') {

        wrapper.className = 'user-msg-container';

        wrapper.innerHTML = `
            <div class="user-message-wrapper">

                <div class="user-msg-bubble">
                    ${contentHTML}
                </div>

                <div class="message-actions">
                    <button class="msg-action-btn"
                        onclick="copyUserMessage(this)">
                        <i class="far fa-copy"></i>
                    </button>

                    <button class="msg-action-btn"
                        onclick="editMessage('${msgId}')">
                        <i class="fas fa-pen"></i>
                    </button>
                </div>

            </div>
        `;

} else {

    wrapper.className = 'ai-msg-container';

    wrapper.innerHTML = `
        <div class="ai-message-wrapper">

            <div class="ai-msg-bubble">
                ${contentHTML}
            </div>

        </div>
    `;
    }

    if (ui.think) {
        ui.display.insertBefore(wrapper, ui.think);
    } else {
        ui.display.appendChild(wrapper);
    }

    ui.display.scrollTop = ui.display.scrollHeight;
    }

function addAiActions(aiId) {

    const wrapper = document.getElementById(aiId);

    if (!wrapper) return;

    const messageWrapper = wrapper.querySelector(".ai-message-wrapper");

    if (!messageWrapper) return;

    // Prevent duplicate action toolbars
    if (messageWrapper.querySelector(".message-actions")) return;

    const actions = document.createElement("div");

    actions.className = "message-actions";

    actions.innerHTML = `
        <button type="button"
            class="msg-action-btn"
            title="Copy response"
            aria-label="Copy response"
            onclick="copyAiMessage(this)">
            <i class="far fa-copy"></i>
        </button>

        <button type="button"
            class="msg-action-btn like-btn"
            title="Good response"
            aria-label="Good response"
            onclick="sendFeedback(this,'like')">
            <i class="far fa-thumbs-up"></i>
        </button>

        <button type="button"
            class="msg-action-btn dislike-btn"
            title="Bad response"
            aria-label="Bad response"
            onclick="sendFeedback(this,'dislike')">
            <i class="far fa-thumbs-down"></i>
        </button>

        <button type="button"
            class="msg-action-btn"
            title="Share response"
            aria-label="Share response"
            onclick="shareMessage(this)">
            <i class="fas fa-share"></i>
        </button>

        <button type="button"
            class="msg-action-btn"
            title="Regenerate response"
            aria-label="Regenerate response"
            onclick="regenerateResponse()">
            <i class="fas fa-rotate-right"></i>
        </button>
    `;

    messageWrapper.appendChild(actions);
}

function appendAiBubble(rawText) {

    const formattedHTML = formatAIResponse(rawText);

    appendBubble(
        'ai',
        formattedHTML,
        'ai-' + Date.now()
    );
}

async function editMessage(msgId) {

    const wrapper = document.getElementById(msgId);

    if (!wrapper || !ui.input) return;

    const textNode = wrapper.querySelector('.msg-text');

    if (!textNode) return;

    ui.input.value = textNode.innerText;

    currentlyEditingId = msgId;

    ui.input.focus();

    if (ui.send) {
        ui.send.innerHTML = '<i class="fas fa-check"></i>';
    }

    toggleButtons();
}

async function copyCode(id, button) {

    const code = document.getElementById(id);

    if (!code) return;

    try {

        await navigator.clipboard.writeText(code.innerText);

        button.innerHTML =
            '<i class="fas fa-check"></i> Copied';

        setTimeout(() => {

            button.innerHTML =
                '<i class="far fa-copy"></i> Copy';

        }, 2000);

    } catch (err) {

        console.error(err);

    }

}

async function copyAiMessage(button) {

    const bubble = button
        .closest('.ai-message-wrapper')
        .querySelector('.ai-msg-bubble');

    if (!bubble) return;

    try {

        await navigator.clipboard.writeText(bubble.innerText);

        const old = button.innerHTML;

        button.innerHTML = '<i class="fas fa-check"></i>';

        setTimeout(() => {
            button.innerHTML = old;
        }, 2000);

    } catch (err) {

        console.error(err);
    }
}

async function copyUserMessage(button) {

    const bubble = button
        .closest('.user-message-wrapper')
        .querySelector('.user-msg-bubble');

    if (!bubble) return;

    try {

        await navigator.clipboard.writeText(bubble.innerText);

        const old = button.innerHTML;

        button.innerHTML = '<i class="fas fa-check"></i>';

        setTimeout(() => {
            button.innerHTML = old;
        }, 2000);

    } catch (err) {

        console.error(err);
    }
}

async function sendFeedback(btn, type) {

    const wrapper = btn.closest('.ai-message-wrapper');

    if (!wrapper) return;

    // Get both feedback buttons
    const likeBtn = wrapper.querySelector('.like-btn');
    const dislikeBtn = wrapper.querySelector('.dislike-btn');

    // Reset buttons to normal state
    if (likeBtn) {
        likeBtn.classList.remove('active-like');
        likeBtn.innerHTML =
            '<i class="fas fa-thumbs-up"></i>';
    }

    if (dislikeBtn) {
        dislikeBtn.classList.remove('active-dislike');
        dislikeBtn.innerHTML =
            '<i class="fas fa-thumbs-down"></i>';
    }

    // Activate selected button
    if (type === 'like' && likeBtn) {

        likeBtn.classList.add('active-like');

        likeBtn.innerHTML =
            '<i class="fas fa-check"></i>';

    } else if (type === 'dislike' && dislikeBtn) {

        dislikeBtn.classList.add('active-dislike');

        dislikeBtn.innerHTML =
            '<i class="fas fa-check"></i>';
    }

    try {

        const message = wrapper
            .querySelector('.ai-msg-bubble')
            ?.innerText || "";

        const response = await fetch(
            `${BACKEND_URL}/api/feedback`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    type,
                    message
                })
            }
        );

        const data = await response.json();

        if (data.success) {

            showFeedbackToast(
                "Thanks for your feedback."
            );

        } else {

            showFeedbackToast(
                "Feedback could not be saved."
            );
        }

    } catch (err) {

        console.error(
            'Feedback failed:',
            err
        );

        showFeedbackToast(
            "Failed to send feedback."
        );
    }
}
    
async function shareMessage(button) {

    const bubble = button
        .closest('.ai-message-wrapper')
        .querySelector('.ai-msg-bubble');

    if (!bubble) return;

    const text = bubble.innerText;

    try {

        if (navigator.share) {

            await navigator.share({
                title: "Naija AI",
                text
            });

        } else {

            await navigator.clipboard.writeText(text);

            alert("Message copied. You can now share it.");
        }

    } catch (err) {

        console.error(err);
    }
}

function likeMessage(button) {

    const wrapper = button.closest('.message-actions');

    if (!wrapper) return;

    wrapper.querySelectorAll('.like-btn')
        .forEach(btn => btn.classList.remove('active-like'));

    wrapper.querySelectorAll('.dislike-btn')
        .forEach(btn => btn.classList.remove('active-dislike'));

    button.classList.add('active-like');
}

function dislikeMessage(button) {

    const wrapper = button.closest('.message-actions');

    if (!wrapper) return;

    wrapper.querySelectorAll('.like-btn')
        .forEach(btn => btn.classList.remove('active-like'));

    wrapper.querySelectorAll('.dislike-btn')
        .forEach(btn => btn.classList.remove('active-dislike'));

    button.classList.add('active-dislike');
}

// --- 6. SIDEBAR HISTORY MANAGEMENT ---
async function loadSidebarHistory() {

    try {

        const { data: { user } } = await sb.auth.getUser();

        if (!user) return;

        const historyList = document.getElementById('chatHistoryList');

        if (!historyList) return;

        historyList.innerHTML = '';

        const listItem = document.createElement('div');

        listItem.className = 'history-item active';

        listItem.innerHTML = `
            <i class="far fa-comments"></i>
            <span>Current Conversation</span>
        `;

        historyList.appendChild(listItem);

    } catch (err) {

        console.error("Error building sidebar tree:", err);
    }
}

function showFeedbackToast(message) {

    let toast = document.getElementById(
        'feedbackToast'
    );

    if (!toast) {

        toast = document.createElement('div');

        toast.id = 'feedbackToast';

        document.body.appendChild(toast);
    }

    toast.textContent = message;

    toast.classList.add('show');

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {

        toast.classList.remove('show');

    }, 2500);
}

init();

// FLOATING SCROLL TO BOTTOM - CHATGPT STYLE

const chatContent = document.querySelector(".chat-content");
const scrollBtn = document.getElementById("scrollToBottomBtn");

let hideScrollBtnTimer;

if (chatContent && scrollBtn) {

    chatContent.addEventListener("scroll", () => {

        const distanceFromBottom =
            chatContent.scrollHeight -
            chatContent.scrollTop -
            chatContent.clientHeight;

        if (distanceFromBottom > 150) {

            // Show button
            scrollBtn.classList.add("show");

            // Reset previous timer
            clearTimeout(hideScrollBtnTimer);

            // Fade out after 3 seconds
            hideScrollBtnTimer = setTimeout(() => {
                scrollBtn.classList.remove("show");
            }, 3000);

        } else {

            // Hide when already at the bottom
            clearTimeout(hideScrollBtnTimer);
            scrollBtn.classList.remove("show");

        }

    });

    // Scroll to latest message when clicked
    scrollBtn.addEventListener("click", () => {

        clearTimeout(hideScrollBtnTimer);

        chatContent.scrollTo({
            top: chatContent.scrollHeight,
            behavior: "smooth"
        });

    });

}
