const heroVisual = document.querySelector(".hero-visual");
const heroPreview = document.querySelector(".hero-preview");

const supportChat = document.getElementById("support-chat");
const supportChatToggle = document.getElementById("support-chat-toggle");
const supportChatClose = document.getElementById("support-chat-close");
const setSupportChatOpen = (isOpen) => {
    if (!supportChat) return;
    if (!isOpen && document.activeElement?.closest(".support-chat-panel")) supportChatToggle?.focus();
    supportChat.classList.toggle("is-open", isOpen);
    supportChatToggle?.setAttribute("aria-expanded", String(isOpen));
    document.getElementById("support-chat-panel")?.setAttribute("aria-hidden", String(!isOpen));
};

supportChat?.addEventListener("click", (event) => event.stopPropagation());
supportChatToggle?.addEventListener("click", (event) => {
    event.preventDefault();
    const isOpen = !supportChat.classList.contains("is-open");
    setSupportChatOpen(isOpen);
});
supportChatClose?.addEventListener("click", () => setSupportChatOpen(false));
if (window.location.hash === "#support-chat") setSupportChatOpen(true);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setSupportChatOpen(false);
});

if (heroVisual && heroPreview && window.matchMedia("(pointer: fine)").matches) {
    let pointerFrame = null;

    heroVisual.addEventListener("pointermove", (event) => {
        const bounds = heroVisual.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - 0.5;
        const y = (event.clientY - bounds.top) / bounds.height - 0.5;

        if (pointerFrame) cancelAnimationFrame(pointerFrame);
        pointerFrame = requestAnimationFrame(() => {
            heroPreview.style.setProperty("--hero-rotate-y", `${x * 5}deg`);
            heroPreview.style.setProperty("--hero-rotate-x", `${y * -5}deg`);
            pointerFrame = null;
        });
    });

    heroVisual.addEventListener("pointerleave", () => {
        heroPreview.style.setProperty("--hero-rotate-y", "0deg");
        heroPreview.style.setProperty("--hero-rotate-x", "0deg");
    });
}

const videoModal = document.getElementById("video-modal");
const imageModal = document.getElementById("image-modal");
const portfolioVideo = document.getElementById("portfolio-video");
const portfolioYoutube = document.getElementById("portfolio-youtube");
const portfolioImage = document.getElementById("portfolio-image");
const mediaTriggers = document.querySelectorAll("[data-video], [data-image]");
const imageModalPrevious = document.querySelector(".image-modal-previous");
const imageModalNext = document.querySelector(".image-modal-next");
let expandedImages = [];
let expandedIndex = 0;

const updateExpandedImage = () => {
    const activeImage = expandedImages[expandedIndex];
    if (!activeImage || !portfolioImage) return;
    portfolioImage.src = activeImage.currentSrc || activeImage.src;
    portfolioImage.alt = activeImage.alt;
};

const comingSoonLinks = document.querySelectorAll(".project-link-coming-soon");
comingSoonLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
        event.preventDefault();
        const toast = document.getElementById("toast");
        const toastMessage = document.getElementById("toast-message");
        if (!toast) return;
        if (toastMessage) toastMessage.textContent = link.dataset.comingSoon || "نعمل على ذلك، قريبًا.";
        toast.classList.add("show");
        window.clearTimeout(window.comingSoonToastTimer);
        window.comingSoonToastTimer = window.setTimeout(() => toast.classList.remove("show"), 4500);
    });
});

document.querySelectorAll(".photography-gallery").forEach((gallery) => {
    const images = [...gallery.querySelectorAll(".gallery-image")];
    const dots = [...gallery.querySelectorAll(".gallery-dot")];
    const openButton = gallery.closest(".project-card")?.querySelector(".gallery-open-button");
    let activeIndex = 0;

    const showImage = (index) => {
        activeIndex = (index + images.length) % images.length;
        images.forEach((image, imageIndex) => image.classList.toggle("is-active", imageIndex === activeIndex));
        dots.forEach((dot, dotIndex) => dot.classList.toggle("is-active", dotIndex === activeIndex));
    };

    gallery.querySelector(".gallery-previous")?.addEventListener("click", (event) => {
        event.stopPropagation();
        showImage(activeIndex - 1);
    });
    gallery.querySelector(".gallery-next")?.addEventListener("click", (event) => {
        event.stopPropagation();
        showImage(activeIndex + 1);
    });
    dots.forEach((dot, dotIndex) => dot.addEventListener("click", (event) => {
        event.stopPropagation();
        showImage(dotIndex);
    }));

    openButton?.addEventListener("click", () => {
        const activeImage = images[activeIndex];
        if (!activeImage || !imageModal || !portfolioImage) return;
        expandedImages = images;
        expandedIndex = activeIndex;
        clearMediaErrors(imageModal);
        updateExpandedImage();
        imageModal.classList.add("is-open");
        imageModal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");
    });
});

const moveExpandedImage = (direction) => {
    if (!expandedImages.length) return;
    expandedIndex = (expandedIndex + direction + expandedImages.length) % expandedImages.length;
    updateExpandedImage();
};

imageModalPrevious?.addEventListener("click", (event) => {
    event.stopPropagation();
    moveExpandedImage(-1);
});
imageModalNext?.addEventListener("click", (event) => {
    event.stopPropagation();
    moveExpandedImage(1);
});

const showcaseVideos = document.querySelectorAll(".work-showcase-video");
if (showcaseVideos.length && "IntersectionObserver" in window) {
    const videoObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            const video = entry.target;
            if (entry.isIntersecting) {
                video.play().catch(() => {});
            } else {
                video.pause();
            }
        });
    }, { rootMargin: "160px 0px", threshold: 0.15 });

    showcaseVideos.forEach((video) => videoObserver.observe(video));
} else {
    showcaseVideos.forEach((video) => video.play().catch(() => {}));
}

const showMediaError = (modal, message) => {
    const error = document.createElement("p");
    error.className = "media-modal-error";
    error.textContent = message;
    modal.append(error);
};

const clearMediaErrors = (modal) => {
    modal.querySelectorAll(".media-modal-error").forEach((error) => error.remove());
};

const closeMediaModal = (modal) => {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    portfolioVideo.pause();
    portfolioVideo.removeAttribute("src");
    portfolioVideo.load();
    if (portfolioYoutube) {
        portfolioYoutube.removeAttribute("src");
        portfolioYoutube.hidden = true;
    }
    portfolioImage.removeAttribute("src");
    clearMediaErrors(modal);
};

mediaTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
        if (trigger.dataset.video) {
            clearMediaErrors(videoModal);
            const videoUrl = trigger.dataset.video;
            const youtubeMatch = videoUrl.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);

            if (youtubeMatch && portfolioYoutube) {
                portfolioVideo.pause();
                portfolioVideo.hidden = true;
                portfolioYoutube.hidden = false;
                portfolioYoutube.src = `https://www.youtube-nocookie.com/embed/${youtubeMatch[1]}?autoplay=1&rel=0&playsinline=1`;
            } else {
                if (portfolioYoutube) {
                    portfolioYoutube.removeAttribute("src");
                    portfolioYoutube.hidden = true;
                }
                portfolioVideo.hidden = false;
                portfolioVideo.src = videoUrl;
            }

            videoModal.classList.add("is-open");
            videoModal.setAttribute("aria-hidden", "false");
            document.body.classList.add("modal-open");
            if (!youtubeMatch) portfolioVideo.play().catch(() => {});
        }

        if (trigger.dataset.image) {
            clearMediaErrors(imageModal);
            portfolioImage.src = trigger.dataset.image;
            imageModal.classList.add("is-open");
            imageModal.setAttribute("aria-hidden", "false");
            document.body.classList.add("modal-open");
        }
    });
});

document.querySelectorAll(".media-modal").forEach((modal) => {
    modal.addEventListener("click", (event) => {
        if (event.target === modal || event.target.classList.contains("media-modal-close")) {
            closeMediaModal(modal);
        }
    });
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        if (videoModal.classList.contains("is-open")) closeMediaModal(videoModal);
        if (imageModal.classList.contains("is-open")) closeMediaModal(imageModal);
    }
});

const homepageTranslations = {
    ar: {
        title: "لينس للتصوير والتصميم والمونتاج",
        toggle: "English",
        toggleLabel: "التبديل إلى الإنجليزية",
        nav: ["المشاريع", "من نحن", "الباقات", "الأسئلة الشائعة", "تواصل معنا"],
        heroKicker: "فيديو • تصميم • تصوير",
        heroTitle: "نحوّل الأفكار إلى <em>قصص بصرية.</em>",
        heroSubtitle: "مونتاج وتصوير وتصميم يخطف الانتباه ويجعل علامتك لا تُنسى.",
        start: "ابدأ مشروعك <i class=\"fas fa-arrow-left\"></i>",
        work: "شاهد أعمالنا",
        proof: ["<i class=\"fas fa-check\"></i> تسليم سريع", "<i class=\"fas fa-check\"></i> جاهز للنشر", "<i class=\"fas fa-check\"></i> أسلوب مميز"],
        studio: "استوديو إبداعي",
        production: "إنتاج لينس",
        idea: "فكرتك <strong>إبداعنا</strong>",
        video: "<i class=\"fas fa-film\"></i> فيديو",
        photo: "<i class=\"fas fa-camera\"></i> صورة",
        reelTitle: "شاهد إبداعنا <em>في الحركة.</em>",
        reelSubtitle: "شاهد أبرز أعمالنا للمبدعين والعلامات التجارية والحملات الرقمية.",
        projectsTitle: "أعمال مختارة",
        projectsSubtitle: "مشاريع حقيقية للقنوات والعلامات التجارية والحملات.",
        projectNames: ["مختارات من سلسلة يوتيوب", "إعلانات منتجات تيك توك", "تصوير فوتوغرافي", "ريلز تعليمية لإنستجرام"],
        projectDescriptions: ["مونتاج سريع مع موشن جرافيك وسرد قصصي يحافظ على تفاعل الجمهور.", "عرض حيوي للمنتجات مع أصوات رائجة وترجمة وخطافات تلفت الانتباه.", "مجموعة صور فوتوغرافية مختارة بعناية لإظهار التفاصيل والهوية.", "محتوى تعليمي واضح مع نصوص وعلامات وخطوات بإيقاع جذاب."],
        projectLinks: ["شاهد الفيديو", "شاهد الفيديو", "شاهد الصور", "شاهد الفيديو", "شاهد المحتوى"],
        packagesTitle: "الباقات",
        packagesSubtitle: "خطط مرنة للمونتاج مصممة حسب محتواك ومنصتك وأهداف نموك.",
        aboutTitle: "من نحن",
        aboutText: "نحن فريق متخصص في مونتاج فيديوهات السوشيال ميديا والتصوير والتصميم. نركز على جذب المشاهد من الثواني الأولى، والحفاظ على تفاعله، وبناء محتوى يحكي قصة قوية بأسلوب مناسب لكل منصة.",
        skillsTitle: "ماذا نقدم",
        skills: ["مونتاج فيديوهات يوتيوب الطويلة", "محتوى قصير لتيك توك وريلز", "الترجمة والكتابة على الفيديو", "موشن جرافيك أساسي", "تلوين وتصميم صوتي", "Premiere Pro وAfter Effects وDaVinci"],
        processTitle: "كيف نعمل معًا",
        processTitles: ["شارك محتواك وأهدافك", "احصل على أسلوب مصمم لك", "راجع وعدّل"],
        processDescriptions: ["احكِ لنا عن قناتك أو علامتك وشارك الملفات الخام ورؤيتك.", "نصمم طريقة مونتاج تناسب هويتك وتساعد محتواك على تحقيق نتائج أفضل.", "ستحصل على نسخة أولية للمراجعة ونعدّلها حتى تصل للنتيجة التي تتخيلها."],
        testimonialsTitle: "ماذا يقول العملاء",
        testimonials: ["\"لينس ساعدني أحوّل قناتي إلى محتوى احترافي. فهمهم للإيقاع والسرد ممتاز.\"", "\"تسليم سريع وجودة احترافية ودائمًا يفهمون المطلوب من أول مرة.\"", "\"الاهتمام بالتفاصيل واضح في كل قصّة وانتقال وترجمة. هذا ما يميزهم.\""],
        authors: ["سارة جونسون", "إيميلي رودريغيز", "ديفيد بارك"],
        roles: ["صانعة محتوى على يوتيوب", "مديرة سوشيال ميديا", "صانع محتوى"],
        faqTitle: "الأسئلة الشائعة",
        faqQuestions: ["كيف يتم تحديد السعر؟", "ما مدة التسليم المعتادة؟", "كم عدد التعديلات المتاحة؟", "كيف نشارك الملفات؟", "هل تعملون مع المبدعين الجدد؟"],
        faqAnswers: ["نوفر باقات أو تسعيرًا لكل فيديو حسب احتياجك. تواصل معنا لنحدد عرضًا مناسبًا لنوع المحتوى ومدته وتعقيده.", "محتوى تيك توك وريلز يستغرق عادة من يومين إلى ثلاثة أيام عمل، وفيديوهات يوتيوب من خمسة إلى سبعة أيام حسب التفاصيل.", "يشمل كل مشروع جولتين من التعديلات لضمان رضاك الكامل.", "يمكنك استخدام Google Drive أو Dropbox أو WeTransfer أو Frame.io، وسنسلّمك الملفات بالجودة والصيغة التي تفضلها.", "نعم، نعمل مع المبدعين في كل المراحل ونصمم أسلوبنا حسب احتياجاتك وأهدافك."],
        contactTitle: "جاهز لتطوير محتواك؟",
        contactSubtitle: "شاركنا قناتك وأسلوبك وأهدافك، وسنرد عليك بأفكار وخيارات مناسبة.",
        labels: ["الاسم *", "البريد الإلكتروني *", "اسم العلامة أو القناة", "المنصات", "نوع المحتوى", "رسالة أو تفاصيل المشروع"],
        platforms: ["يوتيوب", "تيك توك", "إنستجرام", "تصوير", "أخرى"],
        contentTypes: ["محتوى قصير", "محتوى طويل", "الاثنان"],
        send: "إرسال الرسالة",
        direct: "تفضل البريد الإلكتروني؟ تواصل معنا مباشرة على",
        footer: "© 2025 لينس للتصوير. جميع الحقوق محفوظة.",
        modalVideo: "فيديو الأعمال", modalPhoto: "صورة من الأعمال", closeVideo: "إغلاق الفيديو", closePhoto: "إغلاق الصورة"
    },
    en: {
        title: "Lens Photography - graphics Design - editing", toggle: "العربية", toggleLabel: "Switch to Arabic",
        nav: ["PROJECTS", "ABOUT US", "PACKAGES", "FAQ", "CONTACT"], heroKicker: "VIDEO • DESIGN • PHOTOGRAPHY", heroTitle: "We Turn Ideas Into <em>Visual Stories.</em>", heroSubtitle: "Scroll-stopping editing, photography, and graphics built to make your brand impossible to ignore.", start: "Start a project <i class=\"fas fa-arrow-right\"></i>", work: "Explore our work", proof: ["<i class=\"fas fa-check\"></i> Fast turnaround", "<i class=\"fas fa-check\"></i> Platform-ready", "<i class=\"fas fa-check\"></i> Personal style"], studio: "CREATIVE STUDIO", production: "LENS PRODUCTION", idea: "YOUR IDEA <strong>OUR CRAFT</strong>", video: "<i class=\"fas fa-film\"></i> VIDEO", photo: "<i class=\"fas fa-camera\"></i> PHOTO", reelTitle: "Featured Show reel", reelSubtitle: "A highlight of edits for creators, brands, and digital campaigns.", projectsTitle: "Selected Projects", projectsSubtitle: "Real edits for real channels, brands, and campaigns.", projectNames: ["YouTube Series Highlights", "TikTok Product Ads", "Photography photo", "Instagram Tutorial Reels"], projectDescriptions: ["Fast-paced editing with motion graphics and retention-focused storytelling.", "High-energy product showcases with trending sounds, captions, and scroll-stopping hooks.", "A carefully selected photography collection that captures detail and identity.", "Clear how-to content with text overlays, step markers, and engaging pacing."], projectLinks: ["Watch Video", "Watch Video", "Watch photo", "Watch Video", "View project"], packagesTitle: "Packages", packagesSubtitle: "Flexible editing plans built around your content, platform, and growth goals.", aboutTitle: "About Us", aboutText: "We are a creative team specializing in social media video editing, photography, and design. We focus on hooking viewers in the first seconds, maintaining attention, and building strong stories in a style made for each platform.", skillsTitle: "What We Do", skills: ["YouTube long-form editing", "TikTok/Reels short-form content", "Captioning & Subtitles", "Motion Graphics Basics", "Color Grading & Sound Design", "Premiere Pro, After Effects, and DaVinci"], processTitle: "How We Work Together", processTitles: ["Share Your Content & Goals", "Get a Tailored Edit Style", "Review & Refine"], processDescriptions: ["Tell us about your channel or brand and share your raw files and vision.", "We create an editing approach that matches your identity and supports better results.", "You receive a first cut for feedback and we refine it until it feels right."], testimonialsTitle: "What Clients Say", testimonials: ["\"Lens helped me turn my channel into polished content. Their sense of pacing and storytelling is excellent.\"", "\"Fast delivery, professional quality, and they always understand the brief from the start.\"", "\"The attention to detail shows in every cut, transition, and caption. That is what sets them apart.\""], authors: ["Sara Johnson", "Emily Rodriguez", "David Park"], roles: ["YouTube Creator", "Social Media Manager", "Content Creator"], faqTitle: "FAQ", faqQuestions: ["How does pricing work?", "What's the typical turnaround time?", "How many revisions are included?", "How do we share content and files?", "Do you work with new creators?"], faqAnswers: ["We offer packages and per-video pricing depending on your needs. Contact us for a quote based on content type, length, and complexity.", "Short-form content usually takes two to three business days, while YouTube videos take five to seven depending on complexity.", "Every project includes two rounds of revisions to make sure you are fully satisfied.", "You can use Google Drive, Dropbox, WeTransfer, or Frame.io. We deliver in your preferred format and quality.", "Yes. We work with creators at every stage and tailor our approach to your needs and goals."], contactTitle: "Ready to Level Up Your Content?", contactSubtitle: "Share your channel, style, and goals. We'll reply with ideas and options.", labels: ["Name *", "Email *", "Brand / Channel Name", "Platform(s)", "Content Type", "Message / Project Details"], platforms: ["YouTube", "TikTok", "Instagram", "Photography", "Other"], contentTypes: ["Short-form", "Long-form", "Both"], send: "Send Message", direct: "Prefer email? Reach us directly at", footer: "© 2025 Lens Photography. All rights reserved.", modalVideo: "Portfolio video", modalPhoto: "Portfolio photo", closeVideo: "Close video", closePhoto: "Close photo"
    }
};

homepageTranslations.ar.reviewKicker = "تقييم العميل";
homepageTranslations.en.reviewKicker = "CLIENT REVIEW";
homepageTranslations.ar.reviewJourneyTitle = "رحلة العميل <em>لإضافة رأيه.</em>";
homepageTranslations.en.reviewJourneyTitle = "YOUR <em>REVIEW JOURNEY.</em>";
homepageTranslations.ar.reviewJourneySubtitle = "خطوات بسيطة تساعدنا على مشاركة تجربتك مع عملائنا القادمين.";
homepageTranslations.en.reviewJourneySubtitle = "A few simple steps to share your experience with future clients.";
homepageTranslations.ar.reviewSteps = ["افتح صفحة آراء العملاء", "اكتب بياناتك", "اختر الخدمة", "قيّم تجربتك", "أرسل رأيك"];
homepageTranslations.en.reviewSteps = ["Open client reviews", "Enter your details", "Choose a service", "Rate your experience", "Submit your review"];
homepageTranslations.ar.audioReviewTitle = "اسمع رأي <em>عملائنا.</em>";
homepageTranslations.en.audioReviewTitle = "HEAR FROM <em>OUR CLIENTS.</em>";
homepageTranslations.ar.audioReviewSubtitle = "تجارب قصيرة بصوت أصحاب المشاريع الذين وثقوا في لينس.";
homepageTranslations.en.audioReviewSubtitle = "Short audio experiences from clients who trusted Lens.";
homepageTranslations.ar.audioReviewKicker = "آراء بالصوت";
homepageTranslations.en.audioReviewKicker = "AUDIO REVIEWS";
homepageTranslations.ar.discountGiftKicker = "مفاجأة من لينس";
homepageTranslations.en.discountGiftKicker = "A SURPRISE FROM LENS";
homepageTranslations.ar.discountGiftTitle = "خصمك وصل!";
homepageTranslations.en.discountGiftTitle = "YOUR DISCOUNT IS HERE!";
homepageTranslations.ar.discountGiftCopy = "استخدم الكود عند حجز مشروعك القادم";
homepageTranslations.en.discountGiftCopy = "Use the code when booking your next project.";
homepageTranslations.ar.giftLabel = "هدية لك";
homepageTranslations.en.giftLabel = "YOUR GIFT";
homepageTranslations.ar.audioFormTitle = "شاركنا رأيك بصوتك";
homepageTranslations.en.audioFormTitle = "SHARE YOUR AUDIO REVIEW";
homepageTranslations.ar.audioFormDescription = "سجّل رسالة صوتية قصيرة، وبعد الموافقة ستظهر هنا.";
homepageTranslations.en.audioFormDescription = "Record a short voice message. It will appear here after approval.";
homepageTranslations.ar.audioFormButton = "إرسال الرأي الصوتي";
homepageTranslations.en.audioFormButton = "SEND AUDIO REVIEW";
homepageTranslations.ar.writtenFormTitle = "شاركنا رأيك المكتوب";
homepageTranslations.en.writtenFormTitle = "SHARE YOUR WRITTEN REVIEW";
homepageTranslations.ar.writtenFormDescription = "اكتب تجربتك، وبعد الموافقة ستظهر هنا.";
homepageTranslations.en.writtenFormDescription = "Write about your experience. It will appear here after approval.";
homepageTranslations.ar.writtenFormButton = "إرسال الرأي المكتوب";
homepageTranslations.en.writtenFormButton = "SEND WRITTEN REVIEW";
homepageTranslations.ar.reviewName = "اكتب اسمك";
homepageTranslations.en.reviewName = "Your name";
homepageTranslations.ar.reviewService = "اختر الخدمة";
homepageTranslations.en.reviewService = "Choose a service";
homepageTranslations.ar.reviewCountry = "الدولة";
homepageTranslations.en.reviewCountry = "Country";
homepageTranslations.ar.reviewFlag = "علم الدولة";
homepageTranslations.en.reviewFlag = "Country flag";
homepageTranslations.ar.reviewImage = "صورة العميل";
homepageTranslations.en.reviewImage = "Client photo";
homepageTranslations.ar.reviewRating = "قيّم تجربتك";
homepageTranslations.en.reviewRating = "Rate your experience";
homepageTranslations.ar.reviewMessage = "اكتب تجربتك هنا";
homepageTranslations.en.reviewMessage = "Write your experience";
homepageTranslations.ar.reviewRecord = "تسجيل رأيي بصوتي";
homepageTranslations.en.reviewRecord = "RECORD MY REVIEW";
homepageTranslations.ar.reviewStop = "إيقاف التسجيل";
homepageTranslations.en.reviewStop = "STOP RECORDING";
homepageTranslations.ar.reviewServiceOptions = ["اختر الخدمة", "مونتاج فيديو", "تصوير", "تصميم"];
homepageTranslations.en.reviewServiceOptions = ["Choose a service", "Video editing", "Photography", "Design"];
homepageTranslations.ar.reviewRecordingStatus = "يمكنك تسجيل رسالة صوتية قصيرة";
homepageTranslations.en.reviewRecordingStatus = "You can record a short voice message";

const supportChatTranslations = {
    ar: {
        toggle: "تحدث معنا", close: "إغلاق الدردشة", header: "LENS.", online: "متصل الآن", welcomeTitle: "أهلًا بك! 👋", welcomeQuestion: "كيف يمكننا مساعدتك اليوم؟", welcomeSubtitle: "نحن هنا لمساعدتك!", start: "ابدأ المحادثة", replyTime: "اسألنا في أي وقت", introduce: "كلم حد من الفريق", name: "الاسم", email: "البريد الإلكتروني أو رقم الهاتف", contactPlaceholder: "اكتب البريد أو رقم الهاتف", topicLabel: "نوع الاستفسار", topicPlaceholder: "اختر موضوعًا", topicPhoto: "تصوير", topicVideo: "مونتاج فيديو", topicGeneral: "استفسار عام", startConversation: "ابدأ المحادثة", waitingTitle: "شكرًا لتواصلك معنا!", waitingText: "رسالتك وصلت لفريق لينس.", waitingConnect: "هنرد عليك في أقرب وقت.", conversationGreeting: "أهلًا بيك في لينس. اسألني عن الباقات أو مدة التسليم، أو احجز زوم ميتنج.", messagePlaceholder: "اكتب رسالتك...", end: "إنهاء المحادثة", completeTitle: "تم كل شيء بنجاح! 🎉", completeText: "فريقنا سيتواصل معك قريبًا.", ratingQuestion: "كيف كانت تجربتك؟", newConversation: "بدء محادثة جديدة", quickPackages: "الباقات والأسعار", quickDelivery: "مدة التسليم", quickBooking: "احجز جلسة", quickTeam: "كلم حد من الفريق"
    },
    en: {
        toggle: "Chat with us", close: "Close chat", header: "LENS.", online: "Online now", welcomeTitle: "Hi! 👋", welcomeQuestion: "How can we help you today?", welcomeSubtitle: "We're here to help!", start: "Start Chat", replyTime: "Ask us anytime", introduce: "Talk to our team", name: "Your name", email: "Email or phone number", contactPlaceholder: "Enter email or phone", topicLabel: "What do you need help with?", topicPlaceholder: "Select a topic", topicPhoto: "Photography", topicVideo: "Video editing", topicGeneral: "General inquiry", startConversation: "Start Conversation", waitingTitle: "Thanks for reaching out!", waitingText: "Your message has reached the Lens team.", waitingConnect: "We'll get back to you as soon as possible.", conversationGreeting: "Welcome to Lens. Ask me about packages or delivery time, or book a zoom meeting.", messagePlaceholder: "Type your message...", end: "End conversation", completeTitle: "You're all set! 🎉", completeText: "Our team will be with you soon.", ratingQuestion: "How was your experience?", newConversation: "Start a new conversation", quickPackages: "Packages & pricing", quickDelivery: "Delivery time", quickBooking: "Book a session", quickTeam: "Talk to our team"
    }
};

const footerTranslations = {
    ar: { description: "استوديو إبداعي متخصص في التصوير والتصميم والمونتاج.", pagesTitle: "صفحات الموقع", prices: "الأسعار", projects: "أعمالنا", faq: "الأسئلة الشائعة", contact: "تواصل معنا", policyTitle: "سياسات وقوانين", privacy: "سياسة الخصوصية", terms: "شروط الاستخدام", refund: "سياسة الاسترجاع", contactTitle: "تواصل معنا", emailLabel: "البريد الإلكتروني:", phoneLabel: "الهاتف:", addressLabel: "العنوان:", address: "مصر", copyright: "© 2026 لينس. جميع الحقوق محفوظة.", madeWith: "صُنع بإبداع في مصر" },
    en: { description: "A creative studio specializing in photography, design, and video editing.", pagesTitle: "Website Pages", prices: "Pricing", projects: "Our work", faq: "FAQ", contact: "Contact us", policyTitle: "Policies & Legal", privacy: "Privacy policy", terms: "Terms of use", refund: "Refund policy", contactTitle: "Contact us", emailLabel: "Email:", phoneLabel: "Phone:", addressLabel: "Address:", address: "Egypt", copyright: "© 2026 Lens. All rights reserved.", madeWith: "Made creatively in Egypt" }
};

const applyFooterLanguage = (language) => {
    const text = footerTranslations[language] || footerTranslations.ar;
    document.querySelectorAll("[data-footer-text]").forEach((element) => {
        const value = text[element.dataset.footerText];
        if (value) element.textContent = value;
    });
};

const applySupportChatLanguage = (language) => {
    const text = supportChatTranslations[language] || supportChatTranslations.ar;
    document.querySelectorAll("[data-chat-text]").forEach((element) => {
        const value = text[element.dataset.chatText];
        if (value) element.textContent = value;
    });
    document.querySelectorAll("[data-chat-placeholder]").forEach((element) => {
        element.placeholder = text[element.dataset.chatPlaceholder] || element.placeholder;
    });
    const chatNameInput = document.getElementById("support-chat-name");
    if (chatNameInput) chatNameInput.placeholder = language === "en" ? "Ahmed" : "أحمد";
    document.getElementById("support-chat-close")?.setAttribute("aria-label", text.close);
    document.getElementById("support-chat-send")?.setAttribute("aria-label", language === "en" ? "Send message" : "إرسال الرسالة");
    document.querySelector(".support-chat-attach")?.setAttribute("title", language === "en" ? "Attach a file" : "إرفاق ملف");
    document.querySelectorAll("[data-chat-action]").forEach((button) => {
        const key = { packages: "quickPackages", delivery: "quickDelivery", booking: "quickBooking", team: "quickTeam" }[button.dataset.chatAction];
        if (key) button.textContent = text[key];
    });
    const topicOptions = ["topicPlaceholder", "topicPhoto", "topicVideo", "topicGeneral"];
    document.querySelectorAll("#support-chat-topic option").forEach((option, index) => {
        option.textContent = text[topicOptions[index]];
    });
    document.querySelector(".support-chat-rating")?.setAttribute("aria-label", language === "ar" ? "قيّم تجربتك" : "Rate your experience");
    document.dispatchEvent(new CustomEvent("lens-language-change", { detail: { language } }));
};

homepageTranslations.ar.packageEyebrows = ["للمحتوى السريع", "للنمو المستمر", "للعلامات التجارية والحملات"];
homepageTranslations.ar.packageNames = ["البداية", "صانع المحتوى", "العلامة التجارية"];
homepageTranslations.ar.packageDescriptions = ["باقة مركزة للمبدعين الذين يحتاجون فيديوهات قصيرة مصقولة وجاهزة للنشر.", "سير عمل شهري متكامل للمبدعين الذين يريدون أسلوبًا ثابتًا وسردًا أقوى.", "شراكة إبداعية مخصصة للعلامات التجارية والحملات وفِرق المحتوى الكبيرة."];
homepageTranslations.ar.packagePrices = ["100$", "250$", "500$"];
homepageTranslations.ar.packagePeriods = ["لكل مشروع", "شهريًا", "خطة مخصصة"];
homepageTranslations.ar.packageFeatures = [["مونتاج فيديوهات قصيرة", "ترجمة وتصميم صوتي", "جولتان من التعديلات", "تصدير جاهز للمنصة"], ["مونتاج قصير وطويل", "موشن جرافيك وصور مصغرة", "توجيه بصري للمحتوى", "أولوية في التسليم"], ["دعم إبداعي متكامل", "باقات محتوى للحملات", "خيارات تصوير وتصميم", "سير عمل مخصص للمشروع"]];
homepageTranslations.en.packageEyebrows = ["For quick content", "For consistent growth", "For brands and campaigns"];
homepageTranslations.en.packageNames = ["Starter", "Creator", "Brand"];
homepageTranslations.en.packageDescriptions = ["A focused package for creators who need polished short-form videos that are ready to post.", "A complete monthly workflow for creators who want consistency, stronger storytelling, and a recognizable style.", "A tailored creative partnership for brands, campaigns, and teams with a bigger content pipeline."];
homepageTranslations.en.packagePrices = ["Custom quote", "Custom quote", "Custom quote"];
homepageTranslations.en.packagePeriods = ["per project", "monthly", "tailored plan"];
homepageTranslations.en.packageFeatures = [["Short-form video editing", "Captions and sound design", "2 revision rounds", "Platform-ready export"], ["Short-form and long-form edits", "Motion graphics and thumbnails", "Content style direction", "Priority turnaround"], ["Full creative editing support", "Campaign content packages", "Photography and design options", "Dedicated project workflow"]];
homepageTranslations.ar.packageBadge = "الأكثر طلبًا";
homepageTranslations.ar.packageButtons = ["اختر البداية", "اختر صانع المحتوى", "اختر العلامة التجارية"];
homepageTranslations.en.packageBadge = "Most popular";
homepageTranslations.en.packageButtons = ["Choose Starter", "Choose Creator", "Choose Brand"];
homepageTranslations.ar.allOffers = "عرض جميع العروض";
homepageTranslations.en.allOffers = "VIEW ALL OFFERS";
homepageTranslations.ar.projectsTitle = "مختارات من <em>أعمالنا.</em>";
homepageTranslations.en.projectsTitle = "Selected <em>Projects.</em>";
homepageTranslations.ar.aboutTitle = "من نحن <em>ولماذا لينس؟</em>";
homepageTranslations.en.aboutTitle = "About Us <em>and Lens.</em>";
homepageTranslations.ar.aboutSubtitle = "فريق إبداعي يحوّل الفكرة الخام إلى محتوى له حضور وشخصية.";
homepageTranslations.en.aboutSubtitle = "A creative team turning raw ideas into content with presence and personality.";
homepageTranslations.ar.aboutLabel = "خلف الكواليس";
homepageTranslations.en.aboutLabel = "BEHIND THE SCENES";
homepageTranslations.ar.aboutImageLabel = "استوديو لينس الإبداعي";
homepageTranslations.en.aboutImageLabel = "LENS CREATIVE STUDIO";
homepageTranslations.ar.aboutStats = ["3× مجالات إبداعية", "1 رؤية متكاملة"];
homepageTranslations.en.aboutStats = ["3× Creative fields", "1 Unified vision"];
homepageTranslations.ar.processTitle = "كيف نعمل <em>معًا؟</em>";
homepageTranslations.en.processTitle = "How We Work <em>Together.</em>";
homepageTranslations.ar.processSubtitle = "من أول فكرة لحد النسخة النهائية، كل خطوة محسوبة وواضحة.";
homepageTranslations.en.processSubtitle = "From the first idea to the final cut, every step is clear and considered.";
homepageTranslations.ar.processKicker = "خطوات واضحة";
homepageTranslations.en.processKicker = "CLEAR STEPS";
homepageTranslations.ar.testimonialsTitle = "ماذا يقول <em>عملاؤنا؟</em>";
homepageTranslations.en.testimonialsTitle = "What Our <em>Clients Say.</em>";
homepageTranslations.ar.testimonialsSubtitle = "كلمات من أصحاب المحتوى الذين عملنا معهم.";
homepageTranslations.en.testimonialsSubtitle = "A few words from the creators and brands we have worked with.";
homepageTranslations.ar.testimonialsKicker = "تجارب حقيقية";
homepageTranslations.en.testimonialsKicker = "REAL EXPERIENCES";
homepageTranslations.ar.faqTitle = "الأسئلة <em>الشائعة.</em>";
homepageTranslations.en.faqTitle = "Frequently Asked <em>Questions.</em>";
homepageTranslations.ar.faqSubtitle = "إجابات سريعة على أهم الأسئلة قبل بداية مشروعك.";
homepageTranslations.en.faqSubtitle = "Quick answers to the questions that matter before your project begins.";
homepageTranslations.ar.faqKicker = "قبل أن نبدأ";
homepageTranslations.en.faqKicker = "BEFORE WE START";
homepageTranslations.ar.contactTitle = "جاهز لتطوير <em>محتواك؟</em>";
homepageTranslations.en.contactTitle = "Ready to Level Up <em>Your Content?</em>";
homepageTranslations.ar.contactKicker = "لنعمل معًا";
homepageTranslations.en.contactKicker = "LET'S WORK TOGETHER";
homepageTranslations.ar.workShowcaseKicker = "من داخل الاستوديو";
homepageTranslations.en.workShowcaseKicker = "INSIDE THE STUDIO";
homepageTranslations.ar.workShowcaseTitle = "جزء من <em>شغلنا.</em>";
homepageTranslations.en.workShowcaseTitle = "A Glimpse Of <em>Our Work.</em>";
homepageTranslations.ar.workShowcaseSubtitle = "ريلز قصيرة تعرض أسلوبنا في المونتاج والتصوير وصناعة المحتوى.";
homepageTranslations.en.workShowcaseSubtitle = "Short reels showcasing our editing, photography, and content production style.";
homepageTranslations.ar.workShowcaseLabels = ["01 / ريلز مونتاج", "02 / ريلز تصوير", "03 / ريلز هوية بصرية"];
homepageTranslations.en.workShowcaseLabels = ["01 / EDITING REEL", "02 / PHOTO REEL", "03 / BRAND REEL"];
homepageTranslations.ar.workShowcaseNames = ["من اللقطة الخام إلى المشهد", "كل تفصيلة تبدأ من الإضاءة", "هوية تعبر عن القصة"];
homepageTranslations.en.workShowcaseNames = ["From Raw Footage To The Scene", "Every Detail Starts With Light", "An Identity That Tells The Story"];
homepageTranslations.ar.workShowcaseAction = "شاهد الريلز";
homepageTranslations.en.workShowcaseAction = "WATCH REEL";

homepageTranslations.ar.projectsKicker = "أعمالنا الأخيرة";
homepageTranslations.en.projectsKicker = "LATEST WORK";
homepageTranslations.ar.couponKicker = "كود الهدية";
homepageTranslations.en.couponKicker = "GIFT CODE";
homepageTranslations.ar.couponTitle = "استخدم كود الخصم";
homepageTranslations.en.couponTitle = "USE YOUR DISCOUNT CODE";
homepageTranslations.ar.couponDescription = "استخدم الكود الظاهر داخل بوكس الهدية واحصل على خصمك فورًا.";
homepageTranslations.en.couponDescription = "Use the code shown in the gift box to unlock your discount instantly.";
homepageTranslations.ar.couponLabel = "كود الخصم";
homepageTranslations.en.couponLabel = "DISCOUNT CODE";
homepageTranslations.ar.couponButton = "استخدم الكود";
homepageTranslations.en.couponButton = "REDEEM CODE";
homepageTranslations.ar.quickKicker = "تواصل سريع";
homepageTranslations.en.quickKicker = "QUICK CONTACT";
homepageTranslations.ar.quickTitle = "اختار طريقة التواصل المناسبة لك";
homepageTranslations.en.quickTitle = "CHOOSE HOW TO REACH US";
homepageTranslations.ar.quickDescription = "اترك بياناتك وسنرد عليك عبر واتساب أو ديسكورد حسب اختيارك.";
homepageTranslations.en.quickDescription = "Leave your details and we will reply through WhatsApp or Discord.";
homepageTranslations.ar.quickName = "الاسم *";
homepageTranslations.en.quickName = "Name *";
homepageTranslations.ar.quickContact = "رقم الهاتف أو اسم المستخدم *";
homepageTranslations.en.quickContact = "Phone number or username *";
homepageTranslations.ar.quickChannel = "طريقة التواصل *";
homepageTranslations.en.quickChannel = "Contact method *";
homepageTranslations.ar.quickMessage = "رسالتك";
homepageTranslations.en.quickMessage = "Your message";
homepageTranslations.ar.quickSubmit = "إرسال طلب التواصل";
homepageTranslations.en.quickSubmit = "SEND CONTACT REQUEST";

const setTextList = (selector, values, html = false) => document.querySelectorAll(selector).forEach((element, index) => {
    if (values[index] === undefined) return;
    if (html) {
        element.innerHTML = values[index];
        return;
    }
    const icon = element.querySelector("i")?.outerHTML || "";
    element.innerHTML = icon ? `${icon} ${values[index]}` : values[index];
});

const setElementText = (selector, value, html = false) => {
    const element = document.querySelector(selector);
    if (!element) return;
    if (html) {
        element.innerHTML = value;
        return;
    }
    element.textContent = value;
};

const setTrailingText = (selector, value) => {
    const element = document.querySelector(selector);
    if (!element || !element.lastChild) return;
    element.lastChild.textContent = value;
};

const setLabelText = (selector, values) => document.querySelectorAll(selector).forEach((element, index) => {
    const value = values[index];
    if (value === undefined) return;
    const textNode = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (textNode) textNode.textContent = `${value} `;
});

const applyHomepageLanguage = (language) => {
    const text = homepageTranslations[language];
    if (!text) return;

    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    applySupportChatLanguage(language);
    applyFooterLanguage(language);
    document.title = text.title;

    const languageToggle = document.getElementById("language-toggle");
    if (languageToggle) {
        languageToggle.textContent = text.toggle;
        languageToggle.setAttribute("aria-label", text.toggleLabel);
    }

    setTextList(".nav-links a", text.nav);
    document.querySelectorAll("[data-home-text]").forEach((element) => {
        const value = text[element.dataset.homeText];
        if (!value) return;
        const icon = element.querySelector("i")?.outerHTML || "";
        element.innerHTML = icon ? `${icon} ${value}` : value;
    });
    document.querySelectorAll("[data-home-html]").forEach((element) => {
        const value = text[element.dataset.homeHtml];
        if (value) element.innerHTML = value;
    });
    document.querySelectorAll("[data-home-list]").forEach((element) => {
        const values = text[element.dataset.homeList];
        const value = values?.[Number(element.dataset.homeIndex)];
        if (value) element.textContent = value;
    });
    setTrailingText(".hero-kicker", ` ${text.heroKicker}`);
    setElementText(".hero-title", text.heroTitle, true);
    setElementText(".hero-subtitle", text.heroSubtitle);
    setTextList(".hero-buttons .btn", [text.start, text.work], true);
    setTextList(".hero-proof span", text.proof, true);
    setElementText(".hero-tool-badge", `<i class="fas fa-wand-magic-sparkles"></i> ${text.studio}`, true);
    const heroPreviewTopline = document.querySelector(".hero-preview-topline");
    if (heroPreviewTopline && heroPreviewTopline.lastChild && heroPreviewTopline.lastChild.previousSibling) {
        heroPreviewTopline.lastChild.previousSibling.textContent = ` ${text.production} `;
    }
    setElementText(".hero-preview-label", text.idea, true);
    setTextList(".hero-floating-tag", [text.video, text.photo], true);
    setTextList("#Reel .section-title", [text.reelTitle], true); setTextList("#Reel .section-subtitle", [text.reelSubtitle]);
    setTextList("#Projects .section-title", [text.projectsTitle], true); setTextList("#Projects .section-subtitle", [text.projectsSubtitle]);
    setTextList(".project-label", text.projectNames); setTextList(".project-description", text.projectDescriptions); document.querySelectorAll(".project-link").forEach((link, index) => { const label = text.projectLinks[index]; if (label === undefined) return; const icon = link.querySelector("i")?.outerHTML || ""; link.innerHTML = `${label} ${icon}`; });
    setTextList("#Packages .section-title", [text.packagesTitle]); setTextList("#Packages .section-subtitle", [text.packagesSubtitle]); setTextList(".package-eyebrow", text.packageEyebrows); setTextList(".package-name", text.packageNames); setTextList("#Packages .package-description", text.packageDescriptions); document.querySelectorAll(".package-price").forEach((price, index) => { const savedDiscount = JSON.parse(sessionStorage.getItem("lens-discount") || "null"); const basePrice = Number(price.dataset.basePrice); const period = text.packagePeriods[index]; if (savedDiscount && basePrice) { const discountedPrice = Math.round(basePrice * (1 - savedDiscount.discount / 100)); price.innerHTML = `<del>${basePrice}$</del> ${discountedPrice}$<span>${period}</span>`; price.classList.add("has-discount"); } else { price.innerHTML = `${text.packagePrices[index]} <span>${period}</span>`; } }); const packageBadge = document.querySelector(".package-badge"); if (packageBadge) packageBadge.textContent = text.packageBadge; setTextList(".package-button", text.packageButtons); document.querySelectorAll(".package-features").forEach((list, packageIndex) => list.querySelectorAll("li").forEach((item, featureIndex) => { const icon = item.querySelector("i")?.outerHTML || ""; item.innerHTML = `${icon} ${text.packageFeatures[packageIndex][featureIndex]}`; }));
    setElementText(".work-showcase-kicker", `<i class="fas fa-film"></i> ${text.workShowcaseKicker}`, true); setElementText("#WorkShowcase .section-title", text.workShowcaseTitle, true); setElementText("#WorkShowcase .section-subtitle", text.workShowcaseSubtitle); setTextList(".work-showcase-info span", text.workShowcaseLabels); setTextList(".work-showcase-info h3", text.workShowcaseNames); document.querySelectorAll(".work-showcase-overlay").forEach((overlay) => { const icon = overlay.querySelector("i")?.outerHTML || ""; overlay.innerHTML = `${icon} ${text.workShowcaseAction}`; }); setElementText(".packages-all-button", `${text.allOffers} <i class="fas fa-arrow-left"></i>`, true);
    setTextList("#About .section-title", [text.aboutTitle], true); setTextList("#About .about-heading .section-subtitle", [text.aboutSubtitle]); setTrailingText(".about-kicker", ` ${text.aboutLabel}`); setTrailingText(".about-image-label", ` ${text.aboutImageLabel}`); document.querySelectorAll(".about-stats span").forEach((item, index) => { const strong = item.querySelector("strong")?.outerHTML || ""; item.innerHTML = `${strong} ${text.aboutStats[index]}`; }); setElementText(".about-text", text.aboutText); setElementText(".skills-title", text.skillsTitle); document.querySelectorAll(".skills-list li").forEach((item, index) => { const icon = item.querySelector("i")?.outerHTML || ""; item.innerHTML = `${icon} ${text.skills[index]}`; });
    setTextList(".process-section .section-title", [text.processTitle], true); setTextList(".process-section .section-subtitle", [text.processSubtitle]); setTrailingText(".process-kicker", ` ${text.processKicker}`); setTextList(".process-step-title", text.processTitles); setTextList(".process-step-description", text.processDescriptions);
    setTextList("#Testimonials .section-title", [text.testimonialsTitle], true); setTextList("#Testimonials .section-subtitle", [text.testimonialsSubtitle]); setTrailingText(".testimonials-kicker", ` ${text.testimonialsKicker}`); setTextList(".testimonial-quote", text.testimonials); setTextList(".testimonial-author strong", text.authors); setTextList(".testimonial-author span", text.roles);
    setTextList("#FAQ .section-title", [text.faqTitle], true); setTextList("#FAQ .section-subtitle", [text.faqSubtitle]); setTrailingText(".faq-kicker", ` ${text.faqKicker}`); setTextList(".faq-question", text.faqQuestions); setTextList(".faq-answer p", text.faqAnswers);
    setTextList("#Contact .section-title", [text.contactTitle], true); setTextList("#Contact .section-subtitle", [text.contactSubtitle]); setTrailingText(".contact-kicker", ` ${text.contactKicker}`); setTextList(".form-group > label", text.labels); setTextList(".checkbox-label span", text.platforms); setTextList(".radio-label span", text.contentTypes); setElementText("#project-contact-form .btn-submit", text.send);
    setLabelText("#ClientReview .review-form-row label", [text.reviewName, text.reviewService, text.reviewCountry, text.reviewFlag, text.reviewName, text.reviewService, text.reviewCountry, text.reviewFlag]); setLabelText("#ClientReview .review-form-fields > label", [text.reviewMessage]); setTextList("#ClientReview .review-rating > span", [text.reviewRating, text.reviewRating]); setTextList("#ClientReview .review-record-button", [text.reviewRecord]); setTextList("#ClientReview .review-stop-button", [text.reviewStop]); document.querySelectorAll("#ClientReview select[name='review-service']").forEach((select) => select.querySelectorAll("option").forEach((option, index) => { option.textContent = text.reviewServiceOptions[index] || option.textContent; })); document.querySelectorAll("#ClientReview input[name='review-country']").forEach((input) => { input.placeholder = language === "en" ? "Egypt" : "مصر"; }); setTextList("#ClientReview .review-recording-status", [text.reviewRecordingStatus, text.reviewRecordingStatus]);
    document.querySelectorAll("#ClientReview .review-form-row label").forEach((label, index) => { const labels = language === "en" ? ["Your name", "Choose a service", "Country", "Client photo", "Country flag", "Your name", "Choose a service", "Country", "Client photo", "Country flag"] : ["اكتب اسمك", "اختر الخدمة", "الدولة", "صورة العميل", "علم الدولة", "اكتب اسمك", "اختر الخدمة", "الدولة", "صورة العميل", "علم الدولة"]; const textNode = [...label.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()); if (textNode) textNode.textContent = `${labels[index]} `; });
    document.querySelectorAll("#quick-contact-form #preferred-channel option").forEach((option, index) => { option.textContent = (language === "en" ? ["WhatsApp", "Discord"] : ["واتساب", "ديسكورد"])[index]; });
    const contactDirect = document.querySelector(".contact-direct p"); if (contactDirect) contactDirect.innerHTML = `${text.direct} <a href="mailto:lensphotography.202@gmail.com">lensphotography.202@gmail.com</a>`; const footerText = document.querySelector(".footer p"); if (footerText) footerText.textContent = text.footer;
    const videoModal = document.getElementById("video-modal"); const imageModal = document.getElementById("image-modal"); if (videoModal) videoModal.setAttribute("aria-label", text.modalVideo); if (imageModal) imageModal.setAttribute("aria-label", text.modalPhoto); const videoClose = document.querySelector("#video-modal .media-modal-close"); if (videoClose) videoClose.setAttribute("aria-label", text.closeVideo); const imageClose = document.querySelector("#image-modal .media-modal-close"); if (imageClose) imageClose.setAttribute("aria-label", text.closePhoto);
    localStorage.setItem("lens-language", language);
};

const languageToggle = document.getElementById("language-toggle");
if (languageToggle) {
    const savedLanguage = localStorage.getItem("lens-language") || "ar";
    applyHomepageLanguage(savedLanguage);
    languageToggle.addEventListener("click", () => applyHomepageLanguage(document.documentElement.lang === "ar" ? "en" : "ar"));
}

const packageCards = document.querySelectorAll(".package-card");
if (packageCards.length) {
    packageCards.forEach((card) => card.classList.add("package-reveal"));
    if ("IntersectionObserver" in window) {
        const packageObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            });
        }, { threshold: 0.2, rootMargin: "0px 0px -8%" });
        packageCards.forEach((card) => packageObserver.observe(card));
    } else {
        packageCards.forEach((card) => card.classList.add("is-visible"));
    }
}

document.querySelectorAll(".testimonial-play").forEach((button) => {
    button.addEventListener("click", () => button.classList.toggle("is-playing"));
});

document.querySelectorAll(".review-rating button").forEach((button, index, buttons) => {
    button.addEventListener("click", () => buttons.forEach((star, starIndex) => star.classList.toggle("is-selected", starIndex <= index)));
});

const faqItems = document.querySelectorAll(".faq-item");
if (faqItems.length) {
    faqItems.forEach((item) => item.classList.add("faq-reveal"));
    if ("IntersectionObserver" in window) {
        const faqObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            });
        }, { threshold: 0.15, rootMargin: "0px 0px -6%" });
        faqItems.forEach((item) => faqObserver.observe(item));
    } else {
        faqItems.forEach((item) => item.classList.add("is-visible"));
    }
}

const footerRevealItems = document.querySelectorAll(".footer .container > *, .footer-bottom");
if (footerRevealItems.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    footerRevealItems.forEach((item) => item.classList.add("footer-scroll-reveal"));
    if ("IntersectionObserver" in window) {
        const footerObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                entry.target.classList.toggle("is-visible", entry.isIntersecting);
            });
        }, { threshold: 0.12 });
        footerRevealItems.forEach((item) => footerObserver.observe(item));
    } else {
        footerRevealItems.forEach((item) => item.classList.add("is-visible"));
    }
}

portfolioVideo.addEventListener("error", () => {
    showMediaError(videoModal, "Add your video at photo/portfolio-video.mp4 to display it here.");
});

portfolioImage.addEventListener("error", () => {
    showMediaError(imageModal, "Add your photo at photo/portfolio-image.jpg to display it here.");
});

const discountGiftPercent = document.getElementById("discount-gift-percent");
const discountGift = document.getElementById("discount-gift");
const discountGiftTrigger = document.getElementById("discount-gift-trigger");
const discountGiftPanel = document.getElementById("discount-gift-panel");
const discountGiftClose = document.getElementById("discount-gift-close");
const discountGiftCode = document.getElementById("discount-gift-code");
const discountGiftCopy = document.getElementById("discount-gift-copy");
const discountGiftCopyStatus = document.getElementById("discount-gift-copy-status");
const couponEntryInput = document.getElementById("coupon-entry-input");
const applyCouponButton = document.getElementById("apply-coupon");
const couponEntryStatus = document.getElementById("coupon-entry-status");
sessionStorage.removeItem("lens-discount");
sessionStorage.removeItem("lens-discount-end");
let savedDiscount = null;
const campaignEnd = Number(localStorage.getItem("lens-campaign-end")) || Date.now() + 30 * 24 * 60 * 60 * 1000;
localStorage.setItem("lens-campaign-end", campaignEnd);

const createDiscountCode = (discount) => `LENS${discount}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
const applyDiscountToPrices = (discount) => document.querySelectorAll(".package-price[data-base-price]").forEach((price) => {
    const basePrice = Number(price.dataset.basePrice);
    const discountedPrice = Math.round(basePrice * (1 - discount / 100));
    const period = price.querySelector("span")?.textContent || "";
    price.innerHTML = `<del>${basePrice}$</del> ${discountedPrice}$<span>${period}</span>`;
    price.classList.add("has-discount");
});

const updateCouponCountdown = () => {
    const remaining = Math.max(0, campaignEnd - Date.now());
    const values = [Math.floor(remaining / 86400000), Math.floor(remaining / 3600000) % 24, Math.floor(remaining / 60000) % 60, Math.floor(remaining / 1000) % 60];
    ["coupon-days", "coupon-hours", "coupon-minutes", "coupon-seconds"].forEach((id, index) => {
        const element = document.getElementById(id);
        if (element) element.textContent = String(values[index]).padStart(2, "0");
    });
};
updateCouponCountdown();
setInterval(updateCouponCountdown, 1000);

discountGiftTrigger?.addEventListener("click", () => {
    if (!savedDiscount) {
        const discount = Math.floor(Math.random() * 11) + 5;
        savedDiscount = { code: createDiscountCode(discount), discount };
        sessionStorage.setItem("lens-discount", JSON.stringify(savedDiscount));
    }
    discountGiftPercent.textContent = `${savedDiscount.discount}%`;
    discountGiftCode.textContent = savedDiscount.code;
    document.querySelectorAll("[name='discountPercent']").forEach((input) => input.value = savedDiscount.discount);
    document.querySelectorAll("[name='couponCode']").forEach((input) => input.value = savedDiscount.code);
    applyDiscountToPrices(savedDiscount.discount);
    discountGift.classList.add("is-open");
    discountGiftTrigger.setAttribute("aria-expanded", "true");
    discountGiftPanel.setAttribute("aria-hidden", "false");
    discountGiftClose.focus();
});

discountGiftClose?.addEventListener("click", () => {
    discountGift.classList.remove("is-open");
    discountGiftTrigger.setAttribute("aria-expanded", "false");
    discountGiftPanel.setAttribute("aria-hidden", "true");
    discountGiftTrigger.focus();
});

discountGiftCopy?.addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(discountGiftCode.textContent);
        discountGiftCopyStatus.textContent = "تم نسخ الكود";
    } catch {
        discountGiftCopyStatus.textContent = "انسخ الكود يدويًا";
    }
});

applyCouponButton?.addEventListener("click", () => {
    savedDiscount = savedDiscount || JSON.parse(sessionStorage.getItem("lens-discount") || "null");
    const enteredCode = couponEntryInput?.value.trim().toUpperCase();
    if (!savedDiscount || enteredCode !== savedDiscount.code) {
        couponEntryStatus.textContent = "افتح الهدية أولًا للحصول على كود صالح";
        couponEntryStatus.className = "is-invalid";
        return;
    }
    document.querySelectorAll("[name='discountPercent']").forEach((input) => input.value = savedDiscount.discount);
    document.querySelectorAll("[name='couponCode']").forEach((input) => input.value = savedDiscount.code);
    applyDiscountToPrices(savedDiscount.discount);
    couponEntryStatus.textContent = `تم تطبيق خصم ${savedDiscount.discount}%`;
    couponEntryStatus.className = "is-valid";
});

discountGiftClose?.addEventListener("click", () => {
    discountGift.classList.remove("is-open");
    discountGiftTrigger.setAttribute("aria-expanded", "false");
    discountGiftPanel.setAttribute("aria-hidden", "true");
    discountGiftTrigger.focus();
});

discountGiftCopy?.addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(discountGiftCode.textContent);
        discountGiftCopyStatus.textContent = "تم نسخ الكود";
    } catch {
        discountGiftCopyStatus.textContent = "انسخ الكود يدويًا";
    }
});

    document.querySelectorAll(".package-button[data-package-name]").forEach((button) => {
        button.addEventListener("click", () => {
            document.querySelectorAll("#project-package-name, #quick-package-name").forEach((input) => input.value = button.dataset.packageName);
            document.querySelectorAll("#project-package-price, #quick-package-price").forEach((input) => input.value = button.dataset.packagePrice);
        });
    });