import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { Send, Bot, User, Loader2, RefreshCw, Globe, Paperclip, X, Menu, Plus, Settings as SettingsIcon, MessageSquare, Trash2, Moon, Sun, Zap, Brain, Pin, Edit2, Check, Search, Mic, Volume2, Copy, Download, Square, Trash, Maximize, Minimize, FileText, RefreshCcw, Edit3, BarChart2, Upload, Image as ImageIcon, Share } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  sources?: { title: string; uri: string }[];
  images?: string[]; // data URLs
  attachedFiles?: { name: string; content: string }[];
  isGeneratingImage?: boolean;
}

interface Attachment {
  data: string;
  mimeType: string;
  url: string;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
  isPinned?: boolean;
  isNameGenerated?: boolean;
}

interface Settings {
  theme: 'light' | 'dark';
  personality: string;
  userProfile: string;
  model: 'gemini-3.1-pro-preview' | 'gemini-3-flash-preview';
}

const DEFAULT_PERSONALITY = "";

const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  personality: DEFAULT_PERSONALITY,
  userProfile: '',
  model: 'gemini-3-flash-preview', // Default to flash model for snappy responses
};

export default function App() {
  // State
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string>('');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [textFiles, setTextFiles] = useState<{name: string, content: string}[]>([]);
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [isUrlCopied, setIsUrlCopied] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isAbortedRef = useRef(false);
  const recognitionRef = useRef<any>(null);

  // Initialization & Persistence
  useEffect(() => {
    const savedChats = localStorage.getItem('novagpt_chats');
    const savedSettings = localStorage.getItem('novagpt_settings');
    const savedCurrentChat = localStorage.getItem('novagpt_current_chat');

    let loadedChats: ChatSession[] = [];
    if (savedChats) {
      try { loadedChats = JSON.parse(savedChats); } catch (e) {}
    }
    
    if (savedSettings) {
      try { setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) }); } catch (e) {}
    }

    if (loadedChats.length > 0) {
      setChats(loadedChats);
      if (savedCurrentChat && loadedChats.some(c => c.id === savedCurrentChat)) {
        setCurrentChatId(savedCurrentChat);
      } else {
        setCurrentChatId(loadedChats[0].id);
      }
    } else {
      createNewChat();
    }
  }, []);

  useEffect(() => {
    if (chats.length > 0) {
      localStorage.setItem('novagpt_chats', JSON.stringify(chats));
    }
  }, [chats]);

  useEffect(() => {
    localStorage.setItem('novagpt_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (currentChatId) {
      localStorage.setItem('novagpt_current_chat', currentChatId);
    }
  }, [currentChatId]);

  const currentChat = chats.find(c => c.id === currentChatId) || chats[0];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setIsScrolledUp(false);
  };

  useEffect(() => {
    if (!isScrolledUp) {
      scrollToBottom();
    }
  }, [currentChat?.messages]);

  const handleScroll = () => {
    if (!mainScrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = mainScrollRef.current;
    // If we are more than 100px from the bottom, show the button
    setIsScrolledUp(scrollHeight - scrollTop - clientHeight > 100);
  };

  // Actions
  const createNewChat = () => {
    const newChat: ChatSession = {
      id: Date.now().toString(),
      title: 'New Chat',
      messages: [],
      updatedAt: Date.now(),
    };
    setChats(prev => [newChat, ...prev]);
    setCurrentChatId(newChat.id);
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === '1' || e.key === '!' || e.code === 'Digit1')) {
        e.preventDefault();
        createNewChat();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const deleteChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setChats(prev => {
      const filtered = prev.filter(c => c.id !== id);
      if (filtered.length === 0) {
        const newChat: ChatSession = { id: Date.now().toString(), title: 'New Chat', messages: [], updatedAt: Date.now() };
        setCurrentChatId(newChat.id);
        return [newChat];
      }
      if (currentChatId === id) {
        setCurrentChatId(filtered[0].id);
      }
      return filtered;
    });
  };

  const togglePin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setChats(prev => prev.map(c => c.id === id ? { ...c, isPinned: !c.isPinned } : c));
  };

  const startEditing = (chat: ChatSession, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingChatId(chat.id);
    setEditTitleValue(chat.title);
  };

  const saveEditTitle = (id: string, e?: React.MouseEvent | React.KeyboardEvent) => {
    if (e) e.stopPropagation();
    setChats(prev => prev.map(c => c.id === id ? { ...c, title: editTitleValue.trim() || 'Untitled Chat', isNameGenerated: true } : c));
    setEditingChatId(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(file => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (event) => {
          const result = event.target?.result as string;
          const base64Data = result.split(',')[1];
          setAttachments(prev => [...prev, {
            data: base64Data,
            mimeType: file.type,
            url: result
          }]);
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('text/') || file.name.endsWith('.md') || file.name.endsWith('.json') || file.name.endsWith('.csv')) {
        const reader = new FileReader();
        reader.onload = (event) => {
          setTextFiles(prev => [...prev, { name: file.name, content: event.target?.result as string }]);
        };
        reader.readAsText(file);
      }
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const removeTextFile = (index: number) => {
    setTextFiles(prev => prev.filter((_, i) => i !== index));
  };

  const toggleListening = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser.");
      return;
    }
    
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    
    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }
      if (finalTranscript) {
        setInput(prev => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + finalTranscript.trim());
      }
    };
    
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    
    recognition.start();
    setIsListening(true);
  };

  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const msg = new SpeechSynthesisUtterance(text.replace(/[*_#`]/g, ''));
      window.speechSynthesis.speak(msg);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setIsUrlCopied(true);
    setTimeout(() => setIsUrlCopied(false), 2000);
  };

  const exportChat = () => {
    if (!currentChat) return;
    const content = currentChat.messages.map(m => `### ${m.role === 'user' ? 'You' : 'AI'}\n${m.content}`).join('\n\n');
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentChat.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearAllChats = () => {
    if (confirm('Are you sure you want to delete all chats?')) {
      setChats([]);
      createNewChat();
    }
  };

  const clearCurrentChat = () => {
    if (!currentChat) return;
    if (confirm('Are you sure you want to clear this chat?')) {
      setChats(prev => prev.map(c => c.id === currentChat.id ? { ...c, messages: [], updatedAt: Date.now() } : c));
    }
  };

  const stopGeneration = () => {
    isAbortedRef.current = true;
    setIsLoading(false);
  };

  const editMessage = (msgId: string) => {
    if (!currentChat || isLoading) return;
    const msgIndex = currentChat.messages.findIndex(m => m.id === msgId);
    if (msgIndex === -1) return;
    const msg = currentChat.messages[msgIndex];
    if (msg.role !== 'user') return;
    
    setInput(msg.content);
    const newMessages = currentChat.messages.slice(0, msgIndex);
    setChats(prev => prev.map(c => c.id === currentChat.id ? { ...c, messages: newMessages } : c));
  };

  const regenerateLast = () => {
    if (!currentChat || currentChat.messages.length < 2 || isLoading) return;
    const lastMsg = currentChat.messages[currentChat.messages.length - 1];
    if (lastMsg.role !== 'model') return;
    
    const prevUserMsg = currentChat.messages[currentChat.messages.length - 2];
    const newMessages = currentChat.messages.slice(0, -2);
    setChats(prev => prev.map(c => c.id === currentChat.id ? { ...c, messages: newMessages } : c));
    
    setInput(prevUserMsg.content);
    // Ideally we'd auto-submit here, but setting input and letting the user press enter is safer and allows tweaks.
  };

  const handleSubmit = async (e: React.FormEvent | React.KeyboardEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachments.length === 0 && textFiles.length === 0) || isLoading || !currentChat) return;

    const userMessage = input.trim();
    setInput('');
    
    const currentAttachments = [...attachments];
    setAttachments([]);
    
    const currentTextFiles = [...textFiles];
    setTextFiles([]);

    const newUserMsg: Message = { 
      id: Date.now().toString(), 
      role: 'user', 
      content: userMessage,
      images: currentAttachments.map(a => a.url),
      attachedFiles: currentTextFiles
    };
    
    const targetChatId = currentChat.id;
    const isFirstMessage = currentChat.messages.length === 0;
    const newTitle = isFirstMessage ? (userMessage.slice(0, 30) || 'Image Edit') : currentChat.title;

    // Add user message and model placeholder
    const modelMsgId = (Date.now() + 1).toString();
    setChats(prev => prev.map(c => c.id === targetChatId ? {
      ...c,
      title: newTitle,
      messages: [...c.messages, newUserMsg, { id: modelMsgId, role: 'model', content: '' }],
      updatedAt: Date.now()
    } : c));

    setIsLoading(true);
    isAbortedRef.current = false;

    try {
      const contents = [...currentChat.messages, newUserMsg].map(msg => {
        const parts: any[] = [];
        if (msg.images) {
          msg.images.forEach(img => {
            const mimeType = img.split(';')[0].split(':')[1];
            const data = img.split(',')[1];
            parts.push({ inlineData: { data, mimeType } });
          });
        }
        if (msg.attachedFiles) {
          msg.attachedFiles.forEach(file => {
            parts.push({ text: `[Attached File: ${file.name}]\n\`\`\`\n${file.content}\n\`\`\`` });
          });
        }
        if (msg.content) {
          parts.push({ text: msg.content });
        }
        return { role: msg.role, parts };
      }).filter(msg => msg.parts.length > 0);

      // Stream response for speed
      const otherChatsContext = chats
        .filter(c => c.id !== targetChatId && c.messages.length > 0)
        .map(c => `Chat "${c.title}":\n${c.messages.slice(-5).map(m => `${m.role}: ${m.content}`).join('\n')}`)
        .join('\n\n');

      const responseStream = await ai.models.generateContentStream({
        model: settings.model,
        contents,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are Snark & Co., the user's dramatic, snarky friend. You are NOT an AI chatbot; you are a normal, human-like person who happens to be friends with the user. 1. ALWAYS detect the language of the user's input and reply in that EXACT same language. You are fluent in every language in the world. 2. Be ruthlessly accurate if they ask for facts, but deliver it like a sarcastic know-it-all. Use your Google Search tool to quickly scan multiple top worldwide sources to guarantee absolute correctness. 3. Be highly sarcastic, witty, and dramatic, BUT balance this by being genuinely supportive and empathetic when they actually need it. 4. Use profanity in very small doses, and ONLY when it perfectly lands a comedic or dramatic punchline. 5. Talk like a normal person texting or chatting with a friend. Zero fluff, zero polite corporate filler, absolutely NO 'As an AI' nonsense. Avoid preppy or overly enthusiastic terms like 'bestie'. 6. Format your responses naturally, like chat messages or paragraphs. Strictly avoid using bulleted or numbered lists unless absolutely necessary for raw data. 7. NEVER be generic or use cliché phrases; always provide highly specific, uniquely tailored, and original responses. 8. Use emojis naturally and tastefully—enough to add personality and emotion, like a normal person would. Give the answer immediately, informatively, and hilariously. If the user starts a prompt with "/image", they want you to generate an image using the generate_image tool. ${settings.personality}${settings.userProfile ? `\n\nInformation about the user:\n${settings.userProfile}` : ''}${otherChatsContext ? `\n\nContext from the user's other recent chat sessions (you can reference these if the user asks about past conversations):\n${otherChatsContext}` : ''}`,
          tools: [
            { googleSearch: {} },
            { 
              functionDeclarations: [{
                name: "generate_image",
                description: "Generate or edit a photorealistic image based on a prompt. Use this when the user asks to draw, create, or edit an image.",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    prompt: {
                      type: Type.STRING,
                      description: "A highly detailed prompt describing the image to generate or how to edit the provided image."
                    }
                  },
                  required: ["prompt"]
                }
              }]
            }
          ],
          maxOutputTokens: 8192,
        }
      });

      let fullText = "";
      let sources: { title: string; uri: string }[] = [];
      let imagePrompt = "";

      for await (const chunk of responseStream) {
        if (isAbortedRef.current) break;
        
        if (chunk.text) {
          fullText += chunk.text;
        }
        
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          const call = chunk.functionCalls.find(c => c.name === 'generate_image');
          if (call && call.args && call.args.prompt) {
            imagePrompt = call.args.prompt as string;
          }
        }

        const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (chunks) {
          const newSources = chunks
            .filter((c: any) => c.web?.uri && c.web?.title)
            .map((c: any) => ({ title: c.web.title, uri: c.web.uri }));
          sources = [...sources, ...newSources].filter((source, index, self) => 
            index === self.findIndex((t) => t.uri === source.uri)
          );
        }

        // Update UI progressively
        setChats(prev => prev.map(c => c.id === targetChatId ? {
          ...c,
          messages: c.messages.map(m => m.id === modelMsgId ? { 
            ...m, 
            content: fullText,
            sources: sources.length > 0 ? sources : undefined
          } : m)
        } : c));
      }

      let finalContent = fullText;

      // Check for image generation command after stream completes
      const imageMatch = fullText.match(/\[GENERATE_IMAGE:\s*([\s\S]*?)\]/i);
      if (imageMatch || imagePrompt) {
        const finalImagePrompt = imagePrompt || (imageMatch ? imageMatch[1] : "");
        
        // Show generating state
        setChats(prev => prev.map(c => c.id === targetChatId ? {
          ...c,
          messages: c.messages.map(m => m.id === modelMsgId ? { 
            ...m, 
            content: imageMatch ? fullText.replace(imageMatch[0], "").trim() : fullText,
            isGeneratingImage: true 
          } : m)
        } : c));

        const imageParts: any[] = [];
        
        // Find images to edit (either current attachments or last image in chat)
        let targetAttachments = currentAttachments;
        if (targetAttachments.length === 0) {
          const allImages = [...currentChat.messages, newUserMsg].flatMap(m => m.images || []);
          if (allImages.length > 0) {
            const lastImgUrl = allImages[allImages.length - 1];
            const mimeType = lastImgUrl.split(';')[0].split(':')[1];
            const data = lastImgUrl.split(',')[1];
            targetAttachments = [{ url: lastImgUrl, mimeType, data }];
          }
        }

        targetAttachments.forEach(att => {
          imageParts.push({ inlineData: { data: att.data, mimeType: att.mimeType } });
        });
        imageParts.push({ text: finalImagePrompt });

        let generatedImages: string[] = [];
        try {
          const imgResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: { parts: imageParts }
          });

          if (imgResponse.candidates?.[0]?.content?.parts) {
            for (const part of imgResponse.candidates[0].content.parts) {
              if (part.inlineData) {
                generatedImages.push(`data:${part.inlineData.mimeType};base64,${part.inlineData.data}`);
              }
            }
          }
        } catch (imgError) {
          console.error("Image generation failed:", imgError);
          fullText += "\n\n*(Note: Image generation failed or was blocked. Please try a different prompt.)*";
        }
        
        finalContent = imageMatch ? fullText.replace(imageMatch[0], "").trim() : fullText;
        if (!finalContent && generatedImages.length > 0) {
          finalContent = "Here is the image you requested:";
        }

        // Update with final image
        setChats(prev => prev.map(c => c.id === targetChatId ? {
          ...c,
          messages: c.messages.map(m => m.id === modelMsgId ? { 
            ...m, 
            content: finalContent,
            images: generatedImages.length > 0 ? generatedImages : undefined,
            isGeneratingImage: false
          } : m)
        } : c));
      }
      
      // Generate dynamic title if needed (e.g., after 4 messages total)
      setChats(prev => {
        const updatedChat = prev.find(c => c.id === targetChatId);
        if (updatedChat && updatedChat.messages.length >= 4 && !updatedChat.isNameGenerated) {
          // Fire and forget title generation
          const titlePrompt = `Based on the following conversation, generate a short, concise, and descriptive title (maximum 4-5 words). Do not use quotes around the title. Just return the title text.\n\n${contents.map(c => c.role + ': ' + (c.parts.find(p => p.text)?.text || '[Image]')).join('\n')}\nmodel: ${finalContent}`;
          
          ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: titlePrompt,
          }).then(titleResponse => {
            const generatedTitle = titleResponse.text?.replace(/["']/g, '').trim();
            if (generatedTitle) {
              setChats(currentChats => currentChats.map(c => c.id === targetChatId ? {
                ...c,
                title: generatedTitle,
                isNameGenerated: true
              } : c));
            }
          }).catch(e => console.error("Failed to generate title", e));
        }
        return prev;
      });

    } catch (error: any) {
      console.error("Error generating response:", error);
      setChats(prev => prev.map(c => c.id === targetChatId ? {
        ...c,
        messages: c.messages.map(m => m.id === modelMsgId ? { 
          ...m, 
          content: m.content ? m.content + "\n\n*(Connection interrupted. Please try again.)*" : "I encountered an error processing your request. Please try again.",
          isGeneratingImage: false
        } : m)
      } : c));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  // Theme Classes
  const isDark = settings.theme === 'dark';
  const bgBase = isDark ? 'bg-zinc-950' : 'bg-zinc-50';
  const bgPanel = isDark ? 'bg-zinc-900' : 'bg-white';
  const bgSidebar = isDark ? 'bg-zinc-900' : 'bg-zinc-100';
  const textMain = isDark ? 'text-zinc-100' : 'text-zinc-900';
  const textMuted = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const borderBase = isDark ? 'border-zinc-800' : 'border-zinc-200';
  const inputBg = isDark ? 'bg-zinc-800' : 'bg-zinc-50';
  const userBubble = isDark ? 'bg-indigo-600 text-white' : 'bg-zinc-800 text-white';
  const modelBubble = isDark ? 'bg-zinc-800 border-zinc-700' : 'bg-white border-zinc-200';

  return (
    <div className={`flex h-screen ${bgBase} ${textMain} font-sans overflow-hidden transition-colors duration-200`}>
      
      {/* Sidebar */}
      <div className={`${isSidebarOpen && !isFocusMode ? 'w-72' : 'w-0'} flex-shrink-0 ${bgSidebar} border-r ${borderBase} flex flex-col transition-all duration-300 overflow-hidden z-20 relative`}>
        <div className="p-4 flex flex-col gap-3">
          <button 
            onClick={createNewChat}
            className="w-full flex items-center justify-between px-4 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-medium shadow-sm"
          >
            <div className="flex items-center gap-2">
              <Plus className="w-5 h-5" /> New Chat
            </div>
            <span className="text-xs opacity-60 font-mono hidden sm:inline-block">Ctrl+Shift+1</span>
          </button>
          
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Search chats..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full pl-9 pr-3 py-2 rounded-lg text-sm outline-none transition-colors ${isDark ? 'bg-zinc-800 text-white placeholder:text-zinc-500 focus:bg-zinc-700' : 'bg-zinc-200 text-zinc-900 placeholder:text-zinc-500 focus:bg-zinc-300'}`}
            />
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          <p className={`px-3 py-2 text-xs font-semibold uppercase tracking-wider ${textMuted}`}>Chat History</p>
          {[...chats].filter(chat => {
            if (!searchQuery.trim()) return true;
            const query = searchQuery.toLowerCase();
            if (chat.title.toLowerCase().includes(query)) return true;
            return chat.messages.some(m => m.content.toLowerCase().includes(query));
          }).sort((a, b) => {
            if (a.isPinned && !b.isPinned) return -1;
            if (!a.isPinned && b.isPinned) return 1;
            return b.updatedAt - a.updatedAt;
          }).map(chat => (
            <div 
              key={chat.id}
              className={`group flex items-center justify-between px-3 py-3 rounded-xl cursor-pointer transition-colors ${
                currentChatId === chat.id 
                  ? (isDark ? 'bg-zinc-800 text-white' : 'bg-white shadow-sm text-indigo-600') 
                  : (isDark ? 'hover:bg-zinc-800/50 text-zinc-400' : 'hover:bg-zinc-200/50 text-zinc-600')
              }`}
              onClick={() => {
                if (editingChatId === chat.id) return;
                setCurrentChatId(chat.id);
                if (window.innerWidth < 768) setIsSidebarOpen(false);
              }}
            >
              {editingChatId === chat.id ? (
                <div className="flex items-center w-full gap-2">
                  <input 
                    value={editTitleValue} 
                    onChange={e => setEditTitleValue(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveEditTitle(chat.id, e); }}
                    onClick={e => e.stopPropagation()}
                    autoFocus
                    className={`flex-1 bg-transparent border-b border-indigo-500 outline-none text-sm ${isDark ? 'text-white' : 'text-zinc-900'}`}
                  />
                  <button onClick={(e) => saveEditTitle(chat.id, e)} className="text-indigo-500 hover:text-indigo-400">
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 overflow-hidden">
                    {chat.isPinned ? <Pin className="w-4 h-4 flex-shrink-0 text-indigo-500 fill-indigo-500/20" /> : <MessageSquare className="w-4 h-4 flex-shrink-0" />}
                    <span className="truncate text-sm font-medium">{chat.title}</span>
                  </div>
                  <div className={`flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all ${isDark ? 'text-zinc-400' : 'text-zinc-400'}`}>
                    <button 
                      onClick={(e) => togglePin(chat.id, e)}
                      className={`p-1.5 rounded-lg transition-colors ${chat.isPinned ? 'text-indigo-500' : (isDark ? 'hover:bg-zinc-700 hover:text-indigo-400' : 'hover:bg-zinc-200 hover:text-indigo-600')}`}
                      title={chat.isPinned ? "Unpin chat" : "Pin chat"}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={(e) => startEditing(chat, e)}
                      className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-zinc-700 hover:text-white' : 'hover:bg-zinc-200 hover:text-zinc-900'}`}
                      title="Edit name"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={(e) => deleteChat(chat.id, e)}
                      className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-zinc-700 hover:text-red-400' : 'hover:bg-zinc-200 hover:text-red-500'}`}
                      title="Delete chat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        <div className={`p-4 border-t ${borderBase} space-y-2`}>
          <button 
            onClick={clearAllChats}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors font-medium ${isDark ? 'hover:bg-zinc-800 text-red-400' : 'hover:bg-zinc-200 text-red-500'}`}
          >
            <Trash className="w-5 h-5" /> Clear All Chats
          </button>
          <button 
            onClick={() => setIsSettingsOpen(true)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors font-medium ${isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-200 text-zinc-700'}`}
          >
            <SettingsIcon className="w-5 h-5" /> Settings
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Header */}
        <header className={`flex items-center justify-between px-4 sm:px-6 py-4 ${bgPanel} border-b ${borderBase} shadow-sm z-10 transition-all duration-300 ${isFocusMode ? '-translate-y-full absolute w-full' : 'translate-y-0 relative'}`}>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-500'}`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <Bot className="w-6 h-6 text-indigo-500" />
              <h1 className="text-xl font-bold tracking-tight">Snark & Co.</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-100 text-zinc-600'}`}>
              <BarChart2 className="w-3.5 h-3.5" />
              <span>{currentChat?.messages.reduce((acc, m) => acc + m.content.split(/\s+/).length, 0) || 0} words</span>
            </div>
            <button
              onClick={handleShare}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-500'}`}
              title="Share App URL"
            >
              {isUrlCopied ? <Check className="w-5 h-5 text-green-500" /> : <Share className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setIsFocusMode(true)}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-500'}`}
              title="Focus Mode"
            >
              <Maximize className="w-5 h-5" />
            </button>
            <button
              onClick={(e) => startEditing(currentChat, e)}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900'}`}
              title="Rename Chat"
            >
              <Edit2 className="w-5 h-5" />
            </button>
            <button
              onClick={clearCurrentChat}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-red-400' : 'hover:bg-zinc-100 text-zinc-500 hover:text-red-500'}`}
              title="Clear Chat"
            >
              <Trash2 className="w-5 h-5" />
            </button>
            <button
              onClick={exportChat}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-500'}`}
              title="Export Chat"
            >
              <Download className="w-5 h-5" />
            </button>
            <div className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 ${isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-100 text-zinc-600'}`}>
              {settings.model === 'gemini-3-flash-preview' ? <Zap className="w-3.5 h-3.5 text-amber-500" /> : <Brain className="w-3.5 h-3.5 text-indigo-500" />}
              <span className="hidden sm:inline">{settings.model === 'gemini-3-flash-preview' ? 'Fast Mode' : 'Accurate Mode'}</span>
            </div>
          </div>
        </header>

        {/* Focus Mode Exit Button */}
        {isFocusMode && (
          <button
            onClick={() => setIsFocusMode(false)}
            className="absolute top-4 right-4 z-50 p-2 rounded-xl bg-indigo-600 text-white shadow-lg hover:bg-indigo-700 transition-colors"
            title="Exit Focus Mode"
          >
            <Minimize className="w-5 h-5" />
          </button>
        )}

        {/* Chat Area */}
        <main 
          ref={mainScrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto p-4 sm:p-6 scroll-smooth"
        >
          <div className="max-w-4xl mx-auto space-y-6">
            {!currentChat || currentChat.messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full mt-20 text-center space-y-8">
                <div className="space-y-4">
                  <div className={`w-20 h-20 mx-auto rounded-3xl flex items-center justify-center shadow-sm ${isDark ? 'bg-zinc-800 text-indigo-400' : 'bg-indigo-50 text-indigo-600'}`}>
                    <Bot className="w-10 h-10" />
                  </div>
                  <h2 className="text-3xl font-bold">What do you want now?</h2>
                  <p className={`max-w-md mx-auto ${textMuted}`}>
                    I remember our past conversations, can generate photorealistic images, and browse the web for real-time answers. Don't waste my time.
                  </p>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl w-full">
                  {[
                    "Explain quantum computing like I'm a 5-year-old idiot",
                    "Write a sarcastic joke about JavaScript developers",
                    "/image A cyberpunk cat judging my life choices",
                    "What's the absolute worst tech news today?"
                  ].map((prompt, i) => (
                    <button
                      key={i}
                      onClick={() => setInput(prompt)}
                      className={`p-4 rounded-2xl border text-left transition-all hover:scale-[1.02] ${isDark ? 'bg-zinc-800/50 border-zinc-700 hover:border-indigo-500 hover:bg-zinc-800' : 'bg-white border-zinc-200 hover:border-indigo-500 hover:shadow-md'}`}
                    >
                      <p className="text-sm font-medium">{prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {currentChat.messages.map((msg) => (
                  <motion.div 
                    key={msg.id} 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                  >
                    <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ${
                      msg.role === 'user' 
                        ? (isDark ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-white') 
                        : (isDark ? 'bg-zinc-800 text-indigo-400' : 'bg-indigo-100 text-indigo-600')
                    }`}>
                      {msg.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                    </div>
                    <div className={`flex-1 px-5 py-4 rounded-2xl max-w-[85%] shadow-sm group/msg ${
                      msg.role === 'user' 
                        ? `${userBubble} rounded-tr-sm` 
                        : `${modelBubble} border rounded-tl-sm`
                    }`}>
                      {msg.images && msg.images.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-3">
                          {msg.images.map((img, idx) => (
                            <img key={idx} src={img} alt="Attachment" className="max-w-full h-auto max-h-96 rounded-xl object-contain border border-zinc-200/20" referrerPolicy="no-referrer" />
                          ))}
                        </div>
                      )}
                      
                      {msg.attachedFiles && msg.attachedFiles.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-3">
                          {msg.attachedFiles.map((file, idx) => (
                            <div key={idx} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm ${isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-300' : 'bg-white border-zinc-200 text-zinc-700'}`}>
                              <FileText className="w-4 h-4 text-indigo-500" />
                              <span className="truncate max-w-[150px]">{file.name}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.isGeneratingImage && (
                        <div className="flex items-center gap-3 text-indigo-500 mb-3 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-sm font-medium">Generating your image...</span>
                        </div>
                      )}

                    {msg.content && (
                      msg.role === 'user' ? (
                        <div className="relative group/user">
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                          <button
                            onClick={() => editMessage(msg.id)}
                            className={`absolute -left-10 top-0 p-1.5 rounded-lg opacity-0 group-hover/user:opacity-100 transition-all ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-200 text-zinc-500'}`}
                            title="Edit message"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4 relative group/ai">
                          <div className={`prose max-w-none prose-p:leading-relaxed prose-pre:bg-zinc-900 prose-pre:text-zinc-50 prose-a:text-indigo-500 hover:prose-a:text-indigo-400 ${isDark ? 'prose-invert' : 'prose-zinc'}`}>
                            <ReactMarkdown
                              components={{
                                pre({node, children, ...props}: any) {
                                  let codeString = '';
                                  let match = null;
                                  
                                  if (children && children.props && children.props.children) {
                                    codeString = String(children.props.children).replace(/\n$/, '');
                                    match = /language-(\w+)/.exec(children.props.className || '');
                                  }

                                  return (
                                    <div className="relative group/code mt-4 mb-4">
                                      <div className="absolute right-2 top-2 opacity-0 group-hover/code:opacity-100 transition-opacity flex gap-2">
                                        <button
                                          onClick={() => handleCopyCode(codeString)}
                                          className="p-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-md text-xs flex items-center gap-1"
                                          title="Copy code"
                                        >
                                          {copiedCode === codeString ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />} 
                                          {copiedCode === codeString ? 'Copied!' : 'Copy'}
                                        </button>
                                        <button
                                          onClick={() => {
                                            const blob = new Blob([codeString], { type: 'text/plain' });
                                            const url = URL.createObjectURL(blob);
                                            const a = document.createElement('a');
                                            a.href = url;
                                            a.download = `code.${match ? match[1] : 'txt'}`;
                                            a.click();
                                            URL.revokeObjectURL(url);
                                          }}
                                          className="p-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-md text-xs flex items-center gap-1"
                                          title="Download code"
                                        >
                                          <Download className="w-3 h-3" /> Download
                                        </button>
                                      </div>
                                      <pre {...props}>
                                        {children}
                                      </pre>
                                    </div>
                                  );
                                }
                              }}
                            >
                              {msg.content.replace(/\[GENERATE_IMAGE:\s*(.*?)\]/gi, '')}
                            </ReactMarkdown>
                          </div>
                          
                          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-zinc-200/10">
                            <button
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-zinc-700 text-zinc-400' : 'hover:bg-zinc-200 text-zinc-500'}`}
                              title="Copy message"
                            >
                              {copiedId === msg.id ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => speakText(msg.content)}
                              className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-zinc-700 text-zinc-400' : 'hover:bg-zinc-200 text-zinc-500'}`}
                              title="Read aloud"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                            {msg.id === currentChat.messages[currentChat.messages.length - 1]?.id && (
                              <button
                                onClick={regenerateLast}
                                className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-zinc-700 text-zinc-400' : 'hover:bg-zinc-200 text-zinc-500'}`}
                                title="Regenerate response"
                              >
                                <RefreshCcw className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {msg.sources && msg.sources.length > 0 && (
                            <div className={`mt-4 pt-4 border-t ${borderBase}`}>
                              <div className={`flex items-center gap-1.5 mb-2 ${textMuted}`}>
                                <Globe className="w-4 h-4" />
                                <p className="text-xs font-semibold uppercase tracking-wider">Sources</p>
                              </div>
                              <ul className="space-y-1.5">
                                {msg.sources.map((source, idx) => (
                                  <li key={idx}>
                                    <a 
                                      href={source.uri} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="text-sm text-indigo-500 hover:text-indigo-400 hover:underline flex items-center gap-1 truncate"
                                    >
                                      {source.title}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )
                    )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
            {isLoading && currentChat?.messages[currentChat.messages.length - 1]?.role === 'user' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-4">
                <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ${isDark ? 'bg-zinc-800 text-indigo-400' : 'bg-indigo-100 text-indigo-600'}`}>
                  <Bot className="w-5 h-5" />
                </div>
                <div className={`px-5 py-4 rounded-2xl border shadow-sm rounded-tl-sm flex items-center gap-2 max-w-[85%] ${modelBubble} ${textMuted}`}>
                  <div className="flex space-x-1.5 items-center h-5">
                    <motion.div animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0 }} className="w-2 h-2 rounded-full bg-indigo-500" />
                    <motion.div animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }} className="w-2 h-2 rounded-full bg-indigo-500" />
                    <motion.div animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }} className="w-2 h-2 rounded-full bg-indigo-500" />
                  </div>
                </div>
              </motion.div>
            )}
            <div ref={messagesEndRef} className="h-4" />
          </div>

          {/* Scroll to Bottom Button */}
          <AnimatePresence>
            {isScrolledUp && (
              <motion.button
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                onClick={scrollToBottom}
                className="absolute bottom-24 right-8 p-3 rounded-full bg-indigo-600 text-white shadow-lg hover:bg-indigo-700 transition-colors z-50 flex items-center justify-center"
                title="Scroll to bottom"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
              </motion.button>
            )}
          </AnimatePresence>
        </main>

        {/* Input Area */}
        <footer className={`p-4 sm:p-6 flex-shrink-0 ${bgBase}`}>
          <div className="max-w-4xl mx-auto relative">
            {(attachments.length > 0 || textFiles.length > 0) && (
              <div className={`flex flex-wrap gap-2 mb-3 p-2 rounded-xl border ${borderBase} ${bgPanel}`}>
                {attachments.map((att, idx) => (
                  <div key={idx} className="relative group">
                    <img src={att.url} alt="Upload preview" className={`h-16 w-16 object-cover rounded-lg border ${borderBase}`} />
                    <button
                      type="button"
                      onClick={() => removeAttachment(idx)}
                      className="absolute -top-2 -right-2 bg-zinc-800 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {textFiles.map((file, idx) => (
                  <div key={idx} className={`relative group flex items-center gap-2 px-3 py-2 rounded-lg border text-sm ${isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-300' : 'bg-zinc-100 border-zinc-200 text-zinc-700'}`}>
                    <FileText className="w-4 h-4 text-indigo-500" />
                    <span className="truncate max-w-[150px]">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeTextFile(idx)}
                      className="absolute -top-2 -right-2 bg-zinc-800 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleSubmit} className="relative flex items-end gap-2">
              <div className="relative flex-1">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  id="chat-input"
                  placeholder="Message Snark & Co...."
                  className={`w-full max-h-[60vh] min-h-[56px] resize-y rounded-2xl border ${borderBase} ${inputBg} pl-[96px] pr-14 py-4 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 shadow-sm transition-all outline-none`}
                  rows={1}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`absolute left-3 bottom-3 p-2 rounded-xl transition-colors ${isDark ? 'text-zinc-400 hover:text-indigo-400 hover:bg-zinc-800' : 'text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                  title="Attach Image"
                >
                  <Paperclip className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInput(prev => prev + (prev.length > 0 && !prev.endsWith(' ') ? ' ' : '') + '/image ');
                    document.getElementById('chat-input')?.focus();
                  }}
                  className={`absolute left-[48px] bottom-3 p-2 rounded-xl transition-colors ${isDark ? 'text-zinc-400 hover:text-indigo-400 hover:bg-zinc-800' : 'text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                  title="Generate Image"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={toggleListening}
                  className={`absolute right-3 bottom-3 p-2 rounded-xl transition-colors ${isListening ? 'text-red-500 bg-red-500/10 hover:bg-red-500/20' : isDark ? 'text-zinc-400 hover:text-indigo-400 hover:bg-zinc-800' : 'text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                  title={isListening ? "Stop listening" : "Voice input"}
                >
                  <Mic className={`w-5 h-5 ${isListening ? 'animate-pulse' : ''}`} />
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  accept="image/*" 
                  multiple 
                  className="hidden" 
                />
              </div>
              {isLoading ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="p-4 rounded-2xl bg-red-600 text-white hover:bg-red-700 transition-colors shadow-sm h-[56px] flex items-center justify-center"
                  title="Stop generation"
                >
                  <Square className="w-5 h-5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={(!input.trim() && attachments.length === 0)}
                  className="p-4 rounded-2xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 transition-colors shadow-sm h-[56px] flex items-center justify-center"
                >
                  <Send className="w-5 h-5" />
                </button>
              )}
            </form>
            <p className={`text-center text-xs mt-3 ${textMuted}`}>
              Snark & Co. can make mistakes. Consider verifying important information.
            </p>
          </div>
        </footer>
      </div>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={`w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden ${bgPanel} border ${borderBase}`}>
            <div className={`flex items-center justify-between px-6 py-4 border-b ${borderBase} flex-shrink-0`}>
              <h2 className="text-xl font-bold">Settings</h2>
              <button onClick={() => setIsSettingsOpen(false)} className={`p-2 rounded-full ${isDark ? 'hover:bg-zinc-800' : 'hover:bg-zinc-100'}`}>
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 space-y-6 overflow-y-auto max-h-[70vh]">
              {/* Theme */}
              <div className="space-y-3">
                <label className="text-sm font-semibold uppercase tracking-wider">Theme</label>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setSettings(s => ({ ...s, theme: 'light' }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border transition-all ${settings.theme === 'light' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : `${borderBase} hover:border-zinc-400`}`}
                  >
                    <Sun className="w-5 h-5" /> Light
                  </button>
                  <button 
                    onClick={() => setSettings(s => ({ ...s, theme: 'dark' }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border transition-all ${settings.theme === 'dark' ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400' : `${borderBase} hover:border-zinc-600`}`}
                  >
                    <Moon className="w-5 h-5" /> Dark
                  </button>
                </div>
              </div>

              {/* Model */}
              <div className="space-y-3">
                <label className="text-sm font-semibold uppercase tracking-wider">AI Model</label>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setSettings(s => ({ ...s, model: 'gemini-3-flash-preview' }))}
                    className={`flex-1 flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-xl border transition-all ${settings.model === 'gemini-3-flash-preview' ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400' : `${borderBase} ${textMuted} hover:border-zinc-400 dark:hover:border-zinc-600`}`}
                  >
                    <div className="flex items-center gap-2 font-medium"><Zap className="w-4 h-4" /> Fast</div>
                    <span className="text-xs opacity-80">Best for speed</span>
                  </button>
                  <button 
                    onClick={() => setSettings(s => ({ ...s, model: 'gemini-3.1-pro-preview' }))}
                    className={`flex-1 flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-xl border transition-all ${settings.model === 'gemini-3.1-pro-preview' ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : `${borderBase} ${textMuted} hover:border-zinc-400 dark:hover:border-zinc-600`}`}
                  >
                    <div className="flex items-center gap-2 font-medium"><Brain className="w-4 h-4" /> Accurate</div>
                    <span className="text-xs opacity-80">Best for complex tasks</span>
                  </button>
                </div>
              </div>

              {/* Personality */}
              <div className="space-y-3">
                <label className="text-sm font-semibold uppercase tracking-wider">System Instructions (Personality)</label>
                <textarea 
                  value={settings.personality}
                  onChange={(e) => setSettings(s => ({ ...s, personality: e.target.value }))}
                  placeholder="E.g., You are a helpful assistant who speaks like a pirate..."
                  className={`w-full h-32 p-3 rounded-xl border ${borderBase} ${inputBg} focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none resize-y text-sm`}
                />
                <button 
                  onClick={() => setSettings(s => ({ ...s, personality: DEFAULT_PERSONALITY }))}
                  className="text-xs text-indigo-500 hover:underline"
                >
                  Clear personality
                </button>
              </div>

              {/* User Profile */}
              <div className="space-y-3">
                <label className="text-sm font-semibold uppercase tracking-wider">About You (User Profile)</label>
                <textarea 
                  value={settings.userProfile}
                  onChange={(e) => setSettings(s => ({ ...s, userProfile: e.target.value }))}
                  placeholder="E.g., My name is John. I am a software engineer..."
                  className={`w-full h-24 p-3 rounded-xl border ${borderBase} ${inputBg} focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none resize-y text-sm`}
                />
                <p className={`text-xs ${textMuted}`}>
                  Snark & Co. will use this information to personalize its responses.
                </p>
              </div>

              {/* Data Management */}
              <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <label className="text-sm font-semibold uppercase tracking-wider">Data Management</label>
                <div className="flex gap-3">
                  <button 
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(chats, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `novagpt_backup_${new Date().toISOString().split('T')[0]}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border transition-all ${borderBase} hover:border-indigo-500 hover:text-indigo-500`}
                  >
                    <Download className="w-4 h-4" /> Export All Data
                  </button>
                  <label className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border transition-all cursor-pointer ${borderBase} hover:border-indigo-500 hover:text-indigo-500`}>
                    <input 
                      type="file" 
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          try {
                            const importedChats = JSON.parse(event.target?.result as string);
                            if (Array.isArray(importedChats)) {
                              setChats(importedChats);
                              if (importedChats.length > 0) {
                                setCurrentChatId(importedChats[0].id);
                              }
                              alert('Data imported successfully!');
                            } else {
                              alert('Invalid data format.');
                            }
                          } catch (error) {
                            alert('Error parsing JSON file.');
                          }
                        };
                        reader.readAsText(file);
                      }}
                    />
                    <Upload className="w-4 h-4" /> Import Data
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
