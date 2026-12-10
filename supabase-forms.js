import { supabase } from "./supabase-config.js";

const storageBucket = "lens";
let visitorPromise;
const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");

supabase.rpc("increment_site_visits").then(({ error }) => {
    if (error) console.error("Supabase visit counter error:", error);
});

const getVisitor = async () => {
    if (!visitorPromise) {
        visitorPromise = (async () => {
            const { data: { session }, error: sessionError } = await supabase.auth.getSession();
            if (sessionError) throw sessionError;
            if (session?.user) return session.user;
            const { data, error } = await supabase.auth.signInAnonymously();
            if (error) throw error;
            if (!data.user) throw new Error("Anonymous sign-in did not return a user.");
            return data.user;
        })().catch((error) => {
            visitorPromise = null;
            throw error;
        });
    }
    return visitorPromise;
};

const showFormToast = (message) => {
    const toast = document.getElementById("toast");
    const toastMessage = document.getElementById("toast-message");
    if (!toast) return;
    if (toastMessage) toastMessage.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 7000);
};

const saveRequest = async (request) => {
    const visitor = await getVisitor();
    const { data, error } = await supabase
        .from("contact_requests")
        .insert({
            ...request,
            owner_uid: visitor.id,
            status: request.status || "new",
            unread_for_admin: true
        })
        .select("id")
        .single();
    if (error) throw error;
    return data.id;
};

const saveWithTimeout = (request, timeout = 10000) => {
    let timer;
    return Promise.race([
        saveRequest(request),
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("Supabase request timed out.")), timeout);
        })
    ]).finally(() => clearTimeout(timer));
};

const projectForm = document.getElementById("project-contact-form");
projectForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(projectForm);
    const submitButton = projectForm.querySelector(".btn-submit");
    if (submitButton) submitButton.disabled = true;
    try {
        await saveWithTimeout({
            type: "project",
            name: formData.get("name"),
            email: formData.get("email"),
            brand: formData.get("brand") || "",
            platforms: formData.getAll("platform"),
            content_type: formData.get("content-type") || "",
            message: formData.get("message") || "",
            package_name: formData.get("packageName") || "",
            package_price: formData.get("packagePrice") || "",
            discount_percent: formData.get("discountPercent") || "",
            coupon_code: formData.get("couponCode") || "",
            discount_used: Boolean(formData.get("couponCode"))
        });
        projectForm.reset();
        showFormToast("تم إرسال رسالتك بنجاح");
    } catch (error) {
        showFormToast("تعذر إرسال الرسالة، حاول مرة أخرى");
        console.error("Supabase project request error:", error);
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});

const quickContactForm = document.getElementById("quick-contact-form");
quickContactForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(quickContactForm);
    const submitButton = quickContactForm.querySelector(".btn-submit");
    if (submitButton) submitButton.disabled = true;
    try {
        await saveWithTimeout({
            type: "quick",
            name: formData.get("quick-name"),
            contact: formData.get("quick-contact"),
            preferred_channel: formData.get("preferred-channel"),
            message: formData.get("quick-message") || "",
            package_name: formData.get("packageName") || "",
            package_price: formData.get("packagePrice") || "",
            discount_percent: formData.get("discountPercent") || "",
            coupon_code: formData.get("couponCode") || "",
            discount_used: Boolean(formData.get("couponCode"))
        });
        quickContactForm.reset();
        showFormToast("تم إرسال طلب التواصل بنجاح");
    } catch (error) {
        showFormToast("تعذر إرسال الطلب، حاول مرة أخرى");
        console.error("Supabase quick request error:", error);
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});

const supportChatDetailsForm = document.getElementById("support-chat-details-form");
if (supportChatDetailsForm) {
    const chatLanguageText = (arabic, english) => document.documentElement.lang === "en" ? english : arabic;
    const chatMessages = document.getElementById("support-chat-messages");
    const chatInput = document.getElementById("support-chat-input");
    const supportChatRoot = document.getElementById("support-chat");
    const chatComposer = document.querySelector(".support-chat-compose-wrap");
    const agentStatus = document.getElementById("support-chat-agent-status");
    const agentTypingIndicator = document.getElementById("support-chat-agent-typing");
    const agentTypingLabel = document.getElementById("support-chat-agent-typing-label");
    const chatName = document.getElementById("support-chat-name");
    const chatContact = document.getElementById("support-chat-contact");
    const chatTopic = document.getElementById("support-chat-topic");
    const chatSendButton = document.getElementById("support-chat-send");
    const chatFile = document.getElementById("support-chat-file");
    const chatFileName = document.getElementById("support-chat-file-name");
    const formError = document.getElementById("support-chat-form-error");
    const unreadBadge = document.getElementById("support-chat-unread");
    const renderedMessageIds = new Set();
    let unreadCount = Number(localStorage.getItem("lens-chat-unread") || 0);
    let messageChannel;
    let requestChannel;
    let typingChannel;
    let agentTypingTimeout;
    let agentAccepted = false;
    let agentConversationStarted = false;
    let acceptedNoticeShown = false;
    let pendingHandoffMessage = "";
    let assistantReplyPending = false;

    const savedIdentity = localStorage.getItem("lens-chat-identity");
    if (savedIdentity) {
        const [savedName, savedContact] = savedIdentity.split("|");
        chatName.value = savedName || "";
        chatContact.value = savedContact || "";
    }

    const updateUnreadBadge = () => {
        if (!unreadBadge) return;
        unreadBadge.textContent = unreadCount;
        unreadBadge.classList.toggle("is-visible", unreadCount > 0);
    };
    updateUnreadBadge();

    const setChatStep = (step) => {
        supportChatRoot.dataset.chatState = step;
        document.querySelectorAll("[data-chat-step]")
            .forEach((element) => element.classList.toggle("is-active", element.dataset.chatStep === step));
        if (chatComposer) chatComposer.hidden = !["welcome", "conversation"].includes(step);
    };

    const addChatMessage = async (message) => {
        if (!chatMessages) return;
        const element = document.createElement("div");
        element.className = `support-chat-message${["admin", "bot"].includes(message.sender) ? " support-chat-message-bot" : ""}${message.sender === "system" ? " support-chat-message-system" : ""}`;
        if (message.message) {
            const text = document.createElement("span");
            text.textContent = message.message;
            element.append(text);
        }
        if (message.attachment_path) {
            const { data, error } = await supabase.storage
                .from("chat-attachments")
                .createSignedUrl(message.attachment_path, 3600);
            if (error) throw error;
            const image = document.createElement("img");
            image.src = data.signedUrl;
            image.alt = message.attachment_name || chatLanguageText("الصورة المرفقة", "Attached image");
            image.loading = "lazy";
            element.append(image);
        } else if (message.attachment_name) {
            const fileLabel = document.createElement("small");
            fileLabel.textContent = `📎 ${message.attachment_name}`;
            element.append(fileLabel);
        }
        if (message.link) {
            const link = document.createElement("a");
            link.className = "support-chat-message-link";
            link.href = message.link;
            link.textContent = message.linkLabel || chatLanguageText("اعرف أكتر", "Learn more");
            element.append(link);
        }
        if (message.handoff) {
            const handoffButton = document.createElement("button");
            handoffButton.className = "support-chat-message-link";
            handoffButton.type = "button";
            handoffButton.dataset.chatHandoff = "true";
            handoffButton.textContent = chatLanguageText("كلم حد من الفريق", "Talk to our team");
            element.append(handoffButton);
        }
        if (message.sender === "admin") {
            const senderLabel = document.createElement("small");
            senderLabel.className = "support-chat-sender-label";
            senderLabel.textContent = chatLanguageText("فريق لينس", "Lens Team");
            element.append(senderLabel);
        }
        chatMessages.append(element);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    };
    const updateAgentStatus = () => {
        if (!agentStatus) return;
        const statusBadge = agentStatus.closest(".support-chat-agent-status");
        agentStatus.textContent = agentAccepted
            ? chatLanguageText("فريق لينس انضم للمحادثة", "Lens Team joined the chat")
            : agentConversationStarted
                ? chatLanguageText("في انتظار قبول المحادثة", "Waiting for the team to accept")
                : chatLanguageText("فريق لينس متاح للمساعدة", "Lens Team is available to help");
        if (agentTypingLabel) {
            agentTypingLabel.textContent = chatLanguageText("فريق لينس بيكتب...", "Lens Team is typing...");
        }
        statusBadge?.classList.toggle("is-accepted", agentAccepted);
    };
    const setAgentAccepted = (accepted, announce = false) => {
        agentAccepted = accepted;
        updateAgentStatus();
        if (accepted && announce && !acceptedNoticeShown) {
            acceptedNoticeShown = true;
            addChatMessage({
                sender: "system",
                message: chatLanguageText("فريق لينس قبل المحادثة، تقدر تكمل كلامك هنا.", "The Lens Team accepted your chat. You can continue here.")
            });
        }
    };
    const setAgentTyping = (isTyping) => {
        window.clearTimeout(agentTypingTimeout);
        if (agentTypingIndicator) agentTypingIndicator.hidden = !isTyping;
        if (isTyping) {
            setAgentAccepted(true, true);
            if (agentTypingLabel) {
                agentTypingLabel.textContent = chatLanguageText("فريق لينس بيكتب...", "Lens Team is typing...");
            }
            agentTypingTimeout = window.setTimeout(() => {
                if (agentTypingIndicator) agentTypingIndicator.hidden = true;
            }, 3000);
        }
    };
    const clearConversationChannels = () => {
        [messageChannel, requestChannel, typingChannel].forEach((channel) => {
            if (channel) supabase.removeChannel(channel);
        });
        messageChannel = null;
        requestChannel = null;
        typingChannel = null;
        setAgentTyping(false);
    };
    document.addEventListener("lens-language-change", updateAgentStatus);
    updateAgentStatus();

    const normalizeChatText = (value) => value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي");
    const getAssistantReply = (question, action) => {
        const text = normalizeChatText(question);
        if (/منتج|products?/.test(text) && /تصوير|جلسه|سعر|بكام|price|session/.test(text)) {
            return {
                message: chatLanguageText(
                    "سعر تصوير المنتجات بيتحدد حسب عدد المنتجات والتعديلات والتجهيزات المطلوبة. مش هقدر أأكد لك رقم من غير تفاصيل الجلسة، لكن فريقنا يقدر يحسبهولك بدقة.",
                    "Product photography pricing depends on the number of products, editing, and setup required. We need the session details to provide an accurate quote."
                ),
                handoff: true
            };
        }
        if (action === "packages" || /باق|سعر|اسعار|تكلف|بكام|price|pricing|package/.test(text)) {
            return {
                message: chatLanguageText(
                    "عندنا باقات للمحتوى السريع، وباقة شهرية لصناع المحتوى، وخطط مخصصة للعلامات التجارية. السعر بيتحدد حسب نوع المحتوى ومدته وتفاصيله؛ تقدر تشوف الباقات كاملة هنا.",
                    "We offer a quick-content package, a monthly creator package, and tailored plans for brands. Pricing depends on the content type, length, and scope. See the packages here."
                ),
                link: "#Packages",
                linkLabel: chatLanguageText("شوف الباقات والأسعار", "View packages")
            };
        }
        if (action === "delivery" || /تسليم|مده|وقت|كام يوم|delivery|turnaround|how long/.test(text)) {
            return {
                message: chatLanguageText(
                    "فيديوهات تيك توك وريلز بتاخد عادةً من يومين لـ3 أيام عمل، وفيديوهات يوتيوب من 5 لـ7 أيام، حسب تفاصيل المشروع.",
                    "TikTok and Reels videos usually take 2–3 business days. YouTube videos take 5–7 days, depending on the project."
                )
            };
        }
        if (action === "booking" || /احجز|حجز|جلسه|ابدأ مشروع|تصوير|book|session|start a project/.test(text)) {
            return {
                message: chatLanguageText(
                    "يسعدنا نبدأ معاك! ابعت تفاصيل المشروع أو جلسة التصوير من نموذج التواصل، والفريق هيرجع لك بالتفاصيل المناسبة.",
                    "We'd be happy to work with you! Share the details of your project or photo session through our contact form, and our team will follow up."
                ),
                link: "#Contact",
                linkLabel: chatLanguageText("ابدأ مشروعك", "Start your project")
            };
        }
        if (/تعديل|تعديلات|revision/.test(text)) {
            return {
                message: chatLanguageText(
                    "كل مشروع مونتاج بيشمل جولتين من التعديلات. لو عندك متطلبات مختلفة، كلم الفريق ونساعدك.",
                    "Each editing project includes two revision rounds. If you have different requirements, our team can help."
                )
            };
        }
        return null;
    };
    const respondToVisitor = async (question, action) => {
        if (!question && !action) return;
        if (assistantReplyPending) return;
        assistantReplyPending = true;
        try {
            if (question) await addChatMessage({ sender: "client", message: question });
            const typing = document.createElement("div");
            typing.className = "support-chat-message support-chat-message-bot support-chat-typing";
            typing.setAttribute("aria-label", chatLanguageText("جاري كتابة الرد", "Typing a reply"));
            typing.innerHTML = "<span></span><span></span><span></span>";
            chatMessages.append(typing);
            chatMessages.scrollTop = chatMessages.scrollHeight;
            await new Promise((resolve) => setTimeout(resolve, 450));
            typing.remove();
            const reply = getAssistantReply(question, action);
            if (reply) {
                if (reply.handoff) pendingHandoffMessage = question;
                await addChatMessage({ sender: "bot", ...reply });
            } else {
                pendingHandoffMessage = question;
                await addChatMessage({
                    sender: "bot",
                    message: chatLanguageText(
                        "عشان أديك إجابة دقيقة، أقدر أوصلك بفريق لينس يساعدك في التفاصيل.",
                        "For a more accurate answer, I can connect you with the Lens team."
                    ),
                    handoff: true
                });
            }
        } finally {
            assistantReplyPending = false;
        }
    };

    const loadClientMessages = async (requestId) => {
        const { data, error } = await supabase
            .from("chat_messages")
            .select("*")
            .eq("request_id", requestId)
            .order("created_at");
        if (error) throw error;
        for (const message of data) {
            if (renderedMessageIds.has(message.id)) continue;
            renderedMessageIds.add(message.id);
            await addChatMessage(message);
            if (message.sender === "admin" && !document.getElementById("support-chat")?.classList.contains("is-open")) {
                unreadCount += 1;
                localStorage.setItem("lens-chat-unread", String(unreadCount));
                updateUnreadBadge();
                if ("Notification" in window && Notification.permission === "granted") {
                    new Notification("رد جديد من لينس", { body: message.message });
                }
            }
        }
    };

    const subscribeToConversation = (requestId) => {
        agentConversationStarted = true;
        updateAgentStatus();
        clearConversationChannels();
        messageChannel = supabase.channel(`client-messages-${requestId}`)
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "chat_messages",
                filter: `request_id=eq.${requestId}`
            }, () => loadClientMessages(requestId).catch((error) => console.error("Supabase chat refresh error:", error)))
            .subscribe();
        requestChannel = supabase.channel(`client-request-${requestId}`)
            .on("postgres_changes", {
                event: "UPDATE",
                schema: "public",
                table: "contact_requests",
                filter: `id=eq.${requestId}`
            }, ({ new: request }) => {
                setAgentAccepted(request.status === "accepted", request.status === "accepted");
                if (request.status === "resolved") setAgentTyping(false);
                setChatStep(request.status === "resolved" ? "complete" : ["open", "accepted"].includes(request.status) ? "conversation" : "waiting");
            })
            .subscribe();
        typingChannel = supabase.channel(`lens-chat-${requestId}`)
            .on("broadcast", { event: "agent_typing" }, ({ payload }) => {
                setAgentTyping(payload?.isTyping === true);
            })
            .subscribe((status) => {
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    console.error("Supabase chat typing channel error:", status);
                }
            });
        loadClientMessages(requestId).catch((error) => console.error("Supabase chat history error:", error));
    };

    const createConversation = async () => {
        const visitor = await getVisitor();
        const identity = `${chatName.value.trim()}|${chatContact.value.trim()}`;
        let requestId = localStorage.getItem("lens-chat-conversation");
        let isNewConversation = !isUuid(requestId) || localStorage.getItem("lens-chat-identity") !== identity;

        if (!isNewConversation) {
            const { data, error } = await supabase
                .from("contact_requests")
                .select("id,status")
                .eq("id", requestId)
                .eq("owner_uid", visitor.id)
                .maybeSingle();
            if (error) throw error;
            isNewConversation = !data;
            if (data) {
                setAgentAccepted(data.status === "accepted");
                acceptedNoticeShown = data.status === "accepted";
            }
        }

        if (isNewConversation) {
            requestId = await saveWithTimeout({
                type: "chatbot",
                name: chatName.value.trim(),
                contact: chatContact.value.trim(),
                topic: chatTopic.value,
                preferred_channel: "Chatbot",
                message: `Topic: ${chatTopic.value}`,
                status: "open"
            });
            localStorage.setItem("lens-chat-conversation", requestId);
            localStorage.setItem("lens-chat-identity", identity);
            acceptedNoticeShown = false;
            agentConversationStarted = false;
            setAgentAccepted(false);
            updateAgentStatus();
        }
        subscribeToConversation(requestId);
        return requestId;
    };

    document.querySelectorAll("[data-chat-action]").forEach((button) => button.addEventListener("click", () => {
        const action = button.dataset.chatAction;
        const question = button.textContent.trim();
        if (action === "team") {
            chatTopic.value = "استفسار عام";
            addChatMessage({ sender: "client", message: question });
            addChatMessage({ sender: "bot", message: chatLanguageText("اكتب بيانات التواصل، وفريقنا هيرد عليك في أقرب وقت.", "Leave your contact details and our team will get back to you soon.") });
            setChatStep("details");
            return;
        }
        respondToVisitor(question, action).catch((error) => console.error("Local chatbot reply error:", error));
    }));
    chatMessages?.addEventListener("click", (event) => {
        if (!event.target.closest("[data-chat-handoff]")) return;
        chatTopic.value = "استفسار عام";
        addChatMessage({ sender: "bot", message: chatLanguageText("سيب بياناتك عشان أوصلك بفريقنا.", "Leave your details so I can connect you with our team.") });
        setChatStep("details");
    });
    chatFile?.addEventListener("change", () => {
        if (chatFileName) chatFileName.textContent = chatFile.files[0]?.name || "";
    });

    supportChatDetailsForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (formError) formError.textContent = "";
        const button = supportChatDetailsForm.querySelector("button[type=submit]");
        if (button) button.disabled = true;
        try {
            await createConversation();
            setChatStep("conversation");
            if (pendingHandoffMessage && !chatInput.value.trim()) chatInput.value = pendingHandoffMessage;
            pendingHandoffMessage = "";
            if (chatInput.value.trim() || chatFile?.files[0]) sendChatMessage();
        } catch (error) {
            if (formError) formError.textContent = chatLanguageText("تعذر بدء المحادثة، حاول مرة أخرى.", "Could not start the chat. Please try again.");
            console.error("Supabase chatbot start error:", error);
        } finally {
            if (button) button.disabled = false;
        }
    });

    const sendChatMessage = async () => {
        const selectedFile = chatFile?.files[0];
        const messageText = chatInput.value.trim();
        if (!messageText && !selectedFile) return;
        if (supportChatRoot.dataset.chatState === "welcome") {
            if (selectedFile) {
                pendingHandoffMessage = messageText;
                if (formError) formError.textContent = "";
                chatTopic.value = "استفسار عام";
                addChatMessage({ sender: "bot", message: chatLanguageText("عشان نرسل الصورة لفريقنا، اكتب بيانات التواصل الأول.", "To share the image with our team, please leave your contact details first.") });
                setChatStep("details");
                return;
            }
            chatInput.value = "";
            await respondToVisitor(messageText);
            return;
        }
        if (chatSendButton) chatSendButton.disabled = true;
        try {
            const visitor = await getVisitor();
            const requestId = await createConversation();
            let attachmentPath = "";
            if (selectedFile) {
                if (!selectedFile.type.startsWith("image/") || selectedFile.size > 5000000) {
                    throw new Error("Chat attachments must be images smaller than 5 MB.");
                }
                const safeName = selectedFile.name.replace(/[^\w.-]/g, "_");
                attachmentPath = `${visitor.id}/${requestId}/${Date.now()}-${safeName}`;
                const { error } = await supabase.storage
                    .from("chat-attachments")
                    .upload(attachmentPath, selectedFile, { contentType: selectedFile.type, upsert: false });
                if (error) throw error;
            }
            const { data: insertedMessage, error: messageError } = await supabase
                .from("chat_messages")
                .insert({
                    request_id: requestId,
                    sender: "client",
                    message: messageText,
                    attachment_path: attachmentPath,
                    attachment_name: selectedFile?.name || ""
                })
                .select("*")
                .single();
            if (messageError) throw messageError;
            renderedMessageIds.add(insertedMessage.id);
            await addChatMessage(insertedMessage);
            const { error: requestError } = await supabase
                .from("contact_requests")
                .update({ status: agentAccepted ? "accepted" : "open", unread_for_admin: true, updated_at: new Date().toISOString() })
                .eq("id", requestId);
            if (requestError) throw requestError;
            chatInput.value = "";
            if (chatFile) chatFile.value = "";
            if (chatFileName) chatFileName.textContent = "";
        } catch (error) {
            addChatMessage({ sender: "bot", message: chatLanguageText("حصلت مشكلة أثناء الإرسال، حاول مرة أخرى.", "Something went wrong while sending. Please try again.") });
            console.error("Supabase chatbot message error:", error);
        } finally {
            if (chatSendButton) chatSendButton.disabled = false;
        }
    };

    chatSendButton?.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        sendChatMessage();
    });
    chatInput?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            sendChatMessage();
        }
    });

    document.getElementById("support-chat-end")?.addEventListener("click", async () => {
        const conversationId = localStorage.getItem("lens-chat-conversation");
        if (!conversationId) return;
        const { error } = await supabase
            .from("contact_requests")
            .update({ status: "resolved", resolved_at: new Date().toISOString(), unread_for_admin: false })
            .eq("id", conversationId);
        if (error) {
            console.error("Supabase chat close error:", error);
            return;
        }
        localStorage.setItem("lens-chat-last-resolved", conversationId);
        localStorage.removeItem("lens-chat-conversation");
        clearConversationChannels();
        setChatStep("complete");
    });

    document.getElementById("support-chat-new")?.addEventListener("click", () => {
        clearConversationChannels();
        localStorage.removeItem("lens-chat-conversation");
        localStorage.removeItem("lens-chat-identity");
        localStorage.removeItem("lens-chat-rendered-messages");
        localStorage.removeItem("lens-chat-unread");
        renderedMessageIds.clear();
        pendingHandoffMessage = "";
        acceptedNoticeShown = false;
        setAgentAccepted(false);
        unreadCount = 0;
        updateUnreadBadge();
        chatMessages.innerHTML = `<div class="support-chat-message support-chat-message-bot" data-chat-text="conversationGreeting">${chatLanguageText("أهلًا بيك في لينس. اسألني عن الباقات أو مدة التسليم، أو احجز جلسة على طول.", "Welcome to Lens. Ask me about packages or delivery time, or book a session.")}</div>`;
        chatName.value = "";
        chatContact.value = "";
        chatTopic.value = "";
        setChatStep("welcome");
        setChatStep("welcome");
    });

    document.querySelectorAll("[data-rating]").forEach((button) => button.addEventListener("click", async () => {
        const conversationId = localStorage.getItem("lens-chat-conversation") || localStorage.getItem("lens-chat-last-resolved");
        if (isUuid(conversationId)) {
            const { error } = await supabase
                .from("contact_requests")
                .update({ rating: Number(button.dataset.rating) })
                .eq("id", conversationId);
            if (error) console.error("Supabase chat rating error:", error);
        }
        document.querySelectorAll("[data-rating]").forEach((item) => item.classList.toggle("is-selected", Number(item.dataset.rating) <= Number(button.dataset.rating)));
    }));

    const conversationId = localStorage.getItem("lens-chat-conversation");
    if (isUuid(conversationId)) {
        getVisitor().then(async () => {
            const { data, error } = await supabase
                .from("contact_requests")
                .select("status")
                .eq("id", conversationId)
                .maybeSingle();
            if (error) throw error;
            if (!data) {
                localStorage.removeItem("lens-chat-conversation");
                return;
            }
            setAgentAccepted(data.status === "accepted");
            acceptedNoticeShown = data.status === "accepted";
            subscribeToConversation(conversationId);
            setChatStep(data.status === "resolved" ? "complete" : ["open", "accepted"].includes(data.status) ? "conversation" : "waiting");
        }).catch((error) => console.error("Supabase chat restore error:", error));
    }
}

const uploadReviewImage = async (file, folder, reviewId, userId) => {
    if (!(file instanceof File) || !file.size) return "";
    if (!file.type.startsWith("image/")) throw new Error("Review image is invalid.");
    const objectUrl = URL.createObjectURL(file);
    let imageBlob;
    try {
        imageBlob = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => {
                const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(image.width * scale));
                canvas.height = Math.max(1, Math.round(image.height * scale));
                canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Review image compression failed.")), "image/jpeg", 0.78);
            };
            image.onerror = () => reject(new Error("Review image is invalid."));
            image.src = objectUrl;
        });
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
    if (imageBlob.size > 2000000) throw new Error("Review image is too large.");
    const imagePath = `reviews/${userId}/${reviewId}/${folder}.jpg`;
    const { error } = await supabase.storage.from(storageBucket).upload(imagePath, imageBlob, {
        contentType: "image/jpeg",
        upsert: false
    });
    if (error) throw error;
    return supabase.storage.from(storageBucket).getPublicUrl(imagePath).data.publicUrl;
};

const setupReviewForm = (reviewForm, type) => {
    if (!reviewForm) return;
    let recorder;
    let recordingChunks = [];
    let recordedBlob = null;
    let recordingTimer = null;
    const recordButton = reviewForm.querySelector(".review-record-button");
    const stopButton = reviewForm.querySelector(".review-stop-button");
    const status = reviewForm.querySelector(".review-recording-status");
    const preview = reviewForm.querySelector(".review-audio-preview");
    const isAudioForm = type === "audio";
    const imageInput = reviewForm.querySelector('input[name="review-image"]');
    const imageLabel = imageInput?.closest("label");
    if (imageLabel) {
        imageLabel.firstChild.textContent = document.documentElement.lang === "en" ? "Client photo" : "صورة العميل";
    }
    if (imageLabel && !reviewForm.querySelector('input[name="review-flag"]')) {
        const flagLabel = document.createElement("label");
        flagLabel.textContent = document.documentElement.lang === "en" ? "Country flag" : "علم الدولة";
        const flagInput = document.createElement("input");
        flagInput.type = "file";
        flagInput.name = "review-flag";
        flagInput.accept = "image/png,image/jpeg,image/webp";
        flagLabel.append(flagInput);
        imageLabel.parentElement.append(flagLabel);
    }

    const stopRecording = () => {
        if (recorder?.state === "recording") recorder.stop();
        if (recordingTimer) {
            clearTimeout(recordingTimer);
            recordingTimer = null;
        }
        if (recordButton) recordButton.disabled = false;
        if (stopButton) stopButton.disabled = true;
    };

    recordButton?.addEventListener("click", async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            recordingChunks = [];
            recorder = new MediaRecorder(stream, { audioBitsPerSecond: 16000 });
            recorder.addEventListener("dataavailable", (event) => recordingChunks.push(event.data));
            recorder.addEventListener("stop", () => {
                stream.getTracks().forEach((track) => track.stop());
                recordedBlob = new Blob(recordingChunks, { type: recorder.mimeType || "audio/webm" });
                if (preview) {
                    preview.src = URL.createObjectURL(recordedBlob);
                    preview.hidden = false;
                }
                if (status) status.textContent = "تم حفظ التسجيل، يمكنك إرساله الآن";
            });
            recorder.start();
            recordButton.disabled = true;
            if (stopButton) stopButton.disabled = false;
            if (status) status.textContent = "جاري التسجيل... (الحد الأقصى دقيقة)";
            recordingTimer = setTimeout(() => {
                if (status) status.textContent = "تم إيقاف التسجيل بعد دقيقة";
                stopRecording();
            }, 60000);
        } catch (error) {
            if (status) status.textContent = "تعذر الوصول إلى الميكروفون";
            console.error("Review recorder error:", error);
        }
    });
    stopButton?.addEventListener("click", stopRecording);

    reviewForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (recorder?.state === "recording") {
            await new Promise((resolve) => {
                recorder.addEventListener("stop", resolve, { once: true });
                stopRecording();
            });
        }
        const formData = new FormData(reviewForm);
        const rating = reviewForm.querySelectorAll(".review-rating button.is-selected").length;
        const submitButton = reviewForm.querySelector("button[type=submit]");
        if (submitButton) submitButton.disabled = true;
        try {
            if (isAudioForm && !recordedBlob) throw new Error("Record an audio review first.");
            if (recordedBlob && recordedBlob.size > 8000000) throw new Error("Audio recording is too large.");
            const visitor = await getVisitor();
            const reviewId = crypto.randomUUID();
            const imageUrl = await uploadReviewImage(formData.get("review-image"), "photo", reviewId, visitor.id);
            const flagUrl = await uploadReviewImage(formData.get("review-flag"), "flag", reviewId, visitor.id);
            let audioUrl = "";
            if (recordedBlob) {
                const audioPath = `reviews/${visitor.id}/${reviewId}/review.webm`;
                const { error } = await supabase.storage.from(storageBucket).upload(audioPath, recordedBlob, {
                    contentType: recordedBlob.type.split(";")[0] || "audio/webm",
                    upsert: false
                });
                if (error) throw error;
                audioUrl = supabase.storage.from(storageBucket).getPublicUrl(audioPath).data.publicUrl;
            }
            const { error } = await supabase.from("reviews").insert({
                id: reviewId,
                owner_uid: visitor.id,
                name: formData.get("review-name"),
                service: formData.get("review-service"),
                country: formData.get("review-country") || "",
                image_url: imageUrl,
                flag_url: flagUrl,
                message: formData.get("review-message") || "",
                rating,
                type,
                audio_url: audioUrl,
                status: "pending"
            });
            if (error) throw error;
            reviewForm.reset();
            recordedBlob = null;
            if (preview) {
                preview.hidden = true;
                preview.removeAttribute("src");
            }
            if (status) status.textContent = "يمكنك تسجيل رسالة صوتية قصيرة";
            reviewForm.querySelectorAll(".review-rating button").forEach((star) => star.classList.remove("is-selected"));
            showFormToast("تم إرسال تقييمك للمراجعة بنجاح");
        } catch (error) {
            const message = error.message.includes("Audio recording is too large")
                ? "التسجيل كبير جدًا، اجعله أقصر من دقيقة"
                : error.message.includes("Review image")
                    ? "صورة العميل أو العلم غير صالحة أو حجمها كبير"
                    : error.message.includes("Record an audio")
                        ? "سجّل رأيك الصوتي أولًا"
                        : "تعذر إرسال التقييم، حاول مرة أخرى";
            showFormToast(message);
            console.error("Supabase review submission error:", error);
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });
};

setupReviewForm(document.getElementById("audio-client-review-form"), "audio");
setupReviewForm(document.getElementById("written-client-review-form"), "written");

let activeReviewAudio = null;
const connectReviewAudio = (audio, playButton, card) => {
    audio.addEventListener("play", () => {
        if (activeReviewAudio && activeReviewAudio !== audio) activeReviewAudio.pause();
        activeReviewAudio = audio;
        playButton.classList.add("is-playing");
        card.classList.add("is-playing");
    });
    const reset = () => {
        playButton.classList.remove("is-playing");
        card.classList.remove("is-playing");
        if (activeReviewAudio === audio) activeReviewAudio = null;
    };
    audio.addEventListener("pause", reset);
    audio.addEventListener("ended", reset);
    playButton.addEventListener("click", () => audio.paused ? audio.play() : audio.pause());
};

const renderApprovedReviews = async () => {
    const audioGrid = document.querySelector(".audio-testimonials-grid");
    const writtenGrid = document.querySelector(".written-testimonials");
    if (!audioGrid || !writtenGrid) return;
    try {
        const { data, error } = await supabase
            .from("reviews")
            .select("id,name,service,country,image_url,flag_url,message,rating,type,audio_url")
            .eq("status", "approved")
            .order("created_at", { ascending: false });
        if (error) throw error;
        audioGrid.querySelectorAll("[data-review-id]").forEach((card) => card.remove());
        writtenGrid.querySelectorAll("[data-review-id]").forEach((card) => card.remove());
        data.forEach((review) => {
            const isAudio = review.type === "audio";
            const card = document.createElement("article");
            card.dataset.reviewId = review.id;
            card.className = isAudio ? "audio-testimonial-card" : "testimonial-card";
            card.innerHTML = isAudio
                ? `<div class="testimonial-card-top"><div class="testimonial-avatar"></div><div class="testimonial-person"><strong></strong><span></span></div><img class="testimonial-flag" alt="علم الدولة" hidden></div><div class="testimonial-player"><time>رأي عميل</time><div class="testimonial-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><button class="testimonial-play" type="button" aria-label="تشغيل الرأي الصوتي"><i class="fas fa-play"></i></button></div>`
                : `<div class="testimonial-card-top"><div class="testimonial-avatar"></div><div class="testimonial-person"><strong></strong><span></span></div><img class="testimonial-flag" alt="علم الدولة" hidden></div><p class="testimonial-quote"></p><div class="testimonial-author"><strong></strong><span></span></div>`;
            if (review.image_url) {
                const image = document.createElement("img");
                image.src = review.image_url;
                image.alt = `صورة ${review.name || "العميل"}`;
                card.querySelector(".testimonial-avatar").append(image);
            } else {
                card.querySelector(".testimonial-avatar").textContent = (review.name || "ع").trim().charAt(0);
            }
            if (review.flag_url) {
                const flag = card.querySelector(".testimonial-flag");
                flag.src = review.flag_url;
                flag.hidden = false;
            }
            card.querySelector(".testimonial-person strong").textContent = review.name || "عميل لينس";
            card.querySelector(".testimonial-person span").textContent = [review.service, review.country].filter(Boolean).join(" • ") || "تجربة مع لينس";
            const stars = document.createElement("span");
            stars.className = "testimonial-stars";
            stars.setAttribute("aria-label", `${review.rating || 0} من 5 نجوم`);
            stars.textContent = "★".repeat(Number(review.rating) || 0);
            card.querySelector(".testimonial-person").append(stars);
            if (isAudio) {
                if (!review.audio_url) return;
                const audio = new Audio(review.audio_url);
                connectReviewAudio(audio, card.querySelector(".testimonial-play"), card);
                audioGrid.append(card);
            } else {
                card.querySelector(".testimonial-quote").textContent = `"${review.message || "تجربة رائعة مع لينس."}"`;
                card.querySelector(".testimonial-author strong").textContent = review.name || "عميل لينس";
                card.querySelector(".testimonial-author span").textContent = [review.service, review.country].filter(Boolean).join(" • ") || "عميل لينس";
                writtenGrid.append(card);
            }
        });
    } catch (error) {
        console.error("Supabase approved reviews error:", error);
    }
};

renderApprovedReviews();
supabase.channel("public-approved-reviews")
    .on("postgres_changes", { event: "*", schema: "public", table: "reviews" }, () => renderApprovedReviews())
    .subscribe();
