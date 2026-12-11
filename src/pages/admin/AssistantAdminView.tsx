/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مساعد الاجتماعية الذكي - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميثاق: يعمل فعلياً عبر مسار الخادم الآمن، يرتبط بالبيانات المصرح بها، ويصرح بعدم توفر المعلومات دون اختلاق.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  FileText,
  Lightbulb,
  CheckSquare,
  BarChart2,
  BookOpen,
  FolderKanban,
  User,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import { aiService } from '../../services/ai';
import { dbPhase2 } from '../../services/db_phase2';
import { dbService } from '../../services/db';
import { AssistantMessage } from '../../types/phase3';

import { getStoredDocs } from './KnowledgeCenterAdminView';

export const AssistantAdminView: React.FC = () => {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      content: 'أهلاً بك في "مساعد الاجتماعية" المؤسسي. أنا هنا لمساعدتك في تلخيص التقارير، تحليل مؤشرات الأداء، اقتراح المبادرات، واستخراج المهام الميدانية بناءً على البيانات الرسمية المعتمدة للمنصة.',
      timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTaskType, setActiveTaskType] = useState<string>('عام');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // إعداد السياق الحقيقي المصرح به من قاعدة بيانات المنصة
  const buildPlatformContext = () => {
    const live = dbPhase2.getPlatformLiveCounters();
    const projects = dbPhase2.getProjects();
    const initiatives = dbPhase2.getInitiatives();
    const campaigns = dbPhase2.getCampaigns();
    const reports = dbPhase2.getSystemReports();
    const partners = dbPhase2.getPartners();
    const cases = dbPhase2.getSocialCases();
    const families = dbPhase2.getProductiveFamilies();
    const committees = dbPhase2.getReconciliationCommittees();
    const knowledgeDocs = getStoredDocs();

    return {
      identity: {
        platformName: 'الاجتماعية',
        motto: 'حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.',
      },
      liveCounters: live,
      projectsSummary: projects.map((p) => ({
        id: p.id,
        title: p.title,
        status: p.status,
        completion: `${p.completion_rate}%`,
        category: p.category,
        budget: p.budget,
        beneficiaries: p.beneficiary_group,
      })),
      initiativesSummary: initiatives.map((i) => ({
        id: i.id,
        name: i.name,
        stage: i.stage,
        goal: i.goal,
      })),
      campaignsSummary: campaigns.map((c) => ({
        id: c.id,
        title: c.title,
        status: c.status,
        achieved: c.achieved_amount,
        target: c.target_amount,
      })),
      casesSummary: cases.map((c) => ({
        case_number: c.case_number,
        type: c.type,
        location: c.general_location,
        status: c.status,
        priority: c.priority,
      })),
      productiveFamiliesSummary: families.map((f) => ({
        code: f.family_code,
        representative: f.representative_name,
        specialty: f.specialty,
        training: f.training_status,
        sales: f.sales_total,
      })),
      reconciliationCommittees: committees.map((comm) => ({
        name: comm.name,
        membersCount: comm.members.length,
      })),
      knowledgeBase: knowledgeDocs.map((kd) => ({
        title: kd.title,
        category: kd.category,
        summary: kd.content_summary,
      })),
      partnersCount: partners.length,
      reportsCount: reports.length,
    };
  };

  const handleSendMessage = async (customPrompt?: string, task?: string) => {
    const promptToSend = customPrompt || inputMessage.trim();
    if (!promptToSend || loading) return;

    const taskType = task || activeTaskType;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      content: promptToSend,
      taskType,
      timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    };

    const botMsgId = `bot-${Date.now()}`;
    const initialBotMsg: AssistantMessage = {
      id: botMsgId,
      sender: 'assistant',
      content: '',
      taskType,
      timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg, initialBotMsg]);
    if (!customPrompt) setInputMessage('');
    setLoading(true);

    const context = buildPlatformContext();
    
    try {
      const result = await aiService.askAssistantStream(
        promptToSend,
        context,
        taskType,
        (_chunk, accumulated) => {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === botMsgId ? { ...msg, content: accumulated } : msg
            )
          );
        }
      );

      // التأكد من وضع الرد النهائي دون إخفاء أخطاء الاتصال
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== botMsgId) return msg;
          if (!result.success) {
            return {
              ...msg,
              isError: true,
              failedPrompt: promptToSend,
              content:
                result.reply ||
                msg.content ||
                'تعذر الحصول على رد من محرك الذكاء الاصطناعي حالياً. يرجى المحاولة مرة أخرى.',
            };
          }
          return {
            ...msg,
            isError: false,
            content:
              result.reply ||
              msg.content ||
              'لم يرد نص من الخادم. يرجى إعادة صياغة الطلب والمحاولة.',
          };
        })
      );
    } catch {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === botMsgId
            ? {
                ...msg,
                isError: true,
                failedPrompt: promptToSend,
                content:
                  msg.content ||
                  'عذراً، حدث خطأ أثناء استقبال الرد. يرجى إعادة المحاولة.',
              }
            : msg
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // المهام السريعة المسبقة
  const quickTasks = [
    {
      title: 'تحليل مؤشرات المشاريع',
      task: 'تحليل المؤشرات',
      prompt: 'قم بتحليل نسب إنجاز المشاريع الجارية في المنصة، وحدد المشاريع التي حققت أعلى إنجاز والمشاريع التي تتطلب دعماً إضافياً.',
      icon: BarChart2,
    },
    {
      title: 'اقتراح مبادرة تنموية',
      task: 'اقتراح المبادرات',
      prompt: 'اقترح مبادرة اجتماعية تنموية متكاملة (المشكلة، الحل، الفئة المستهدفة، والمؤشرات المقترحة) تتماشى مع مسارات المنصة.',
      icon: Lightbulb,
    },
    {
      title: 'استخراج مهام ميدانية',
      task: 'استخراج المهام',
      prompt: 'استخرج قائمة مهام ميدانية منظمة لفرق العمل الميداني والزيارات لمتابعة الحالات الاجتماعية والمشاريع.',
      icon: CheckSquare,
    },
    {
      title: 'تلخيص التقارير الحالية',
      task: 'تلخيص التقارير',
      prompt: 'لخص الوضع العام للمنصة والإنجازات المسجلة حتى الآن من واقع السجلات المتاحة بصورة موجزة ومؤسسية.',
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-6 text-right h-[calc(100vh-140px)] flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3 border-b border-slate-200 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">مساعد الاجتماعية</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            المساعد الذكي المؤسسي - مرتبط بالسجلات المصرح بها، ملتزم بالحوكمة وعدم اختلاق البيانات.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>متصل بالسجلات الفعلية</span>
          </span>
        </div>
      </div>

      {/* Quick Action Badges */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
        {quickTasks.map((qt, idx) => {
          const Icon = qt.icon;
          return (
            <button
              key={idx}
              onClick={() => {
                setActiveTaskType(qt.task);
                handleSendMessage(qt.prompt, qt.task);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-xs font-bold text-slate-700 hover:text-blue-700 transition shrink-0 cursor-pointer shadow-2xs"
            >
              <Icon className="w-3.5 h-3.5 text-blue-600" />
              <span>{qt.title}</span>
            </button>
          );
        })}
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 bg-white rounded-3xl border border-slate-200 p-6 overflow-y-auto space-y-4 shadow-xs">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start gap-3 ${
              msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${
                msg.sender === 'user'
                  ? 'bg-blue-700 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            </div>

            <div
              className={`max-w-2xl rounded-3xl p-4 sm:p-5 text-xs sm:text-sm leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-blue-600 text-white rounded-tl-sm'
                  : msg.isError
                    ? 'bg-rose-50 text-rose-900 border border-rose-200 rounded-tr-sm space-y-2'
                    : 'bg-slate-50 text-slate-800 border border-slate-200/80 rounded-tr-sm space-y-2'
              }`}
            >
              {msg.taskType && msg.sender === 'assistant' && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-block mb-1 ${
                    msg.isError ? 'text-rose-700 bg-rose-100' : 'text-blue-700 bg-blue-50'
                  }`}
                >
                  المهمة: {msg.taskType}
                </span>
              )}

              <div className="whitespace-pre-wrap leading-relaxed font-sans">
                {msg.content ? (
                  <div className="space-y-2">
                    <div className="flex items-start gap-2">
                      {msg.isError && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />}
                      <span>
                        {msg.content}
                        {loading && msg.sender === 'assistant' && msg.id === messages[messages.length - 1]?.id && (
                          <span className="inline-block w-1.5 h-3.5 bg-blue-600 mr-1 animate-pulse align-middle" />
                        )}
                      </span>
                    </div>
                    {msg.isError && msg.failedPrompt && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleSendMessage(msg.failedPrompt, msg.taskType)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>إعادة المحاولة</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-2 text-blue-600 font-medium text-xs animate-pulse py-1">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>جارِ الاتصال بمحرك الذكاء الاصطناعي وبث الرد مباشرة...</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200/40 text-[10px] opacity-75">
                <span>{msg.timestamp}</span>
                {msg.sender === 'assistant' && !msg.isError && (
                  <button
                    onClick={() => handleCopy(msg.id, msg.content)}
                    className="flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>نسخ النص</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Box */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs shrink-0 flex items-center gap-3">
        <input
          type="text"
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          placeholder="اكتب سؤالك أو طلبك لمساعد الاجتماعية (مثال: لخص المشاريع المكتملة، اقترح خطة ميدانية...)"
          className="flex-1 text-xs px-3 py-2 bg-transparent outline-none text-slate-800 placeholder-slate-400 font-medium"
        />

        <button
          onClick={() => handleSendMessage()}
          disabled={!inputMessage.trim() || loading}
          className={`p-2.5 rounded-xl transition flex items-center justify-center cursor-pointer ${
            inputMessage.trim() && !loading
              ? 'bg-blue-700 text-white hover:bg-blue-800 shadow-xs'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
          }`}
        >
          <Send className="w-4 h-4 transform rotate-180" />
        </button>
      </div>
    </div>
  );
};
