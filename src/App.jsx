import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  writeBatch 
} from 'firebase/firestore';
import { 
  Users, 
  BarChart3, 
  Settings, 
  CheckCircle2, 
  Clock, 
  Download, 
  Plus, 
  Trash2, 
  RotateCcw, 
  MessageSquare, 
  AlertCircle,
  UserCheck,
  ChevronRight,
  Star,
  X,
  Lock,
  LogOut,
  ShieldCheck,
  Copy,
  ChevronDown,
  ChevronUp,
  Upload
} from 'lucide-react';

// --- Firebase Initialization ---
// 3단계에서 복사하신 본인의 실제 firebaseConfig 값으로 교체하세요.
const firebaseConfig = typeof __firebase_config !== 'undefined' 
  ? JSON.parse(__firebase_config) 
  : {
      apiKey: "AIzaSyB5DYsdbg0-Scct_Fw4R6riihDDIMeagZk",
      authDomain: "peer-eval-ccfde.firebaseapp.com",
      projectId: "peer-eval-ccfde",
      storageBucket: "peer-eval-ccfde.firebasestorage.app",
      messagingSenderId: "1059203416201",
      appId: "1:1059203416201:web:5a246e37a6b3a4d7b14658"
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- Authorized Professor Emails ---
// 실제 사용 시 교수자 본인의 Google 이메일 주소를 아래 배열에 추가하세요.
const AUTHORIZED_PROFESSOR_EMAILS = [
  'chban97@gmail.com'
];

// --- Default Sample Data ---
const SAMPLE_GROUPS = [];

const DEFAULT_COURSE = '기본 수업';
const getCourseName = (group) => (group?.course && group.course.trim()) ? group.course.trim() : DEFAULT_COURSE;

const EVALUATION_QUESTIONS = [
  { id: 'q1', short: 'Q1', category: '참여 및 책임', shortCat: '참여/책임', label: '회의에 제시간에 참석하고, 자신이 맡은 역할과 마감을 성실히 지켰다.' },
  { id: 'q2', short: 'Q2', category: '기여 및 문제해결', shortCat: '기여/문제해결', label: '프로젝트에 도움이 되는 자료를 조사하거나, 실질적인 아이디어를 제시하였다.' },
  { id: 'q3', short: 'Q3', category: '소통 및 협력', shortCat: '소통/협력', label: '다른 조원의 의견을 존중하고 경청하며, 원활하게 소통하고 협력하였다.' },
  { id: 'q4', short: 'Q4', category: '주도성 및 팀 지원', shortCat: '주도성/지원', label: '어려움이 있을 때 먼저 나서서 해결하려 하거나, 다른 조원을 적극적으로 도왔다.' }
];

const SCALE_GUIDELINES = [
  { score: 5, label: '매우 우수', desc: '기대 이상으로 기여함', color: 'bg-indigo-600 text-white border-indigo-600' },
  { score: 4, label: '우수', desc: '성실하게 역할을 수행함', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { score: 3, label: '보통', desc: '기본 역할을 수행함', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  { score: 2, label: '미흡', desc: '기여가 부족함', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { score: 1, label: '매우 미흡', desc: '거의 참여하지 않음', color: 'bg-rose-50 text-rose-700 border-rose-200' }
];

const getScaleLabel = (score) => {
  const found = SCALE_GUIDELINES.find(g => g.score === Number(score));
  return found ? found.label : '';
};

const DEFAULT_PEER_SCORE = { q1: 4, q2: 4, q3: 4, q4: 4 };
const QUICK_TAGS = ['적극적 참여', '소통 원활', '성실함', '자료조사 우수', '발표/정리 우수', '시간 엄수'];

const normalizeScoreObj = (val) => {
  if (val && typeof val === 'object') {
    return {
      q1: Number(val.q1 ?? 4),
      q2: Number(val.q2 ?? 4),
      q3: Number(val.q3 ?? 4),
      q4: Number(val.q4 ?? 4)
    };
  }
  return { ...DEFAULT_PEER_SCORE };
};

const getScoreTotal = (scoreObj) => {
  const s = normalizeScoreObj(scoreObj);
  return s.q1 + s.q2 + s.q3 + s.q4;
};

export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('student');

  // Professor & Student Auth State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [studentAuthLoading, setStudentAuthLoading] = useState(false);
  const [demoProfessorEmail, setDemoProfessorEmail] = useState(null);
  const [showRulesGuide, setShowRulesGuide] = useState(false);

  // Firestore Data State
  const [groups, setGroups] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Student Evaluation Flow State
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedStudentName, setSelectedStudentName] = useState('');
  const [scores, setScores] = useState({});
  const [comments, setComments] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Dashboard Course Filter & Feedback Modal State
  const [dashboardCourseFilter, setDashboardCourseFilter] = useState('ALL');
  const [feedbackModal, setFeedbackModal] = useState(null);

  // Group Management State
  const [newGroupCourse, setNewGroupCourse] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [manageCourseFilter, setManageCourseFilter] = useState('ALL');
  const [newMemberInputs, setNewMemberInputs] = useState({});
  const [csvUploading, setCsvUploading] = useState(false);

  // Custom Notification & Confirm Modal State
  const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const isGoogleUser = Boolean(user && !user.isAnonymous && user.email);
  const activeProfessorEmail = isGoogleUser ? user.email : demoProfessorEmail;
  const isAuthorizedProfessor = Boolean(
    activeProfessorEmail &&
    (AUTHORIZED_PROFESSOR_EMAILS.includes(activeProfessorEmail) || demoProfessorEmail)
  );

  useEffect(() => {
    if (!isAuthorizedProfessor && activeTab !== 'student') {
      setActiveTab('student');
    }
  }, [isAuthorizedProfessor, activeTab]);

  // --- Student Google Sign-In Handler ---
  const handleStudentGoogleSignIn = async () => {
    setStudentAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const email = result.user?.email || '';
      showToast(`${email} 계정으로 로그인되었습니다.`);
    } catch (err) {
      console.error('Student Google Sign-In error:', err);
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/unauthorized-domain' || err.code === 'auth/operation-not-allowed') {
        showToast('Google 로그인 팝업이 차단되었습니다. 브라우저 팝업 차단을 해제해 주세요.', 'error');
      } else if (err.code !== 'auth/popup-closed-by-user') {
        showToast('Google 로그인 중 오류가 발생했습니다.', 'error');
      }
    } finally {
      setStudentAuthLoading(false);
    }
  };

  // --- Professor Google Sign-In / Sign-Out Handlers ---
  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const email = result.user?.email || '';
      if (AUTHORIZED_PROFESSOR_EMAILS.includes(email)) {
        setDemoProfessorEmail(null);
        setAuthModalOpen(false);
        setActiveTab('dashboard');
        showToast(`${email} 계정으로 교수자 로그인되었습니다.`);
      } else {
        setAuthError(`접근 권한이 없습니다 (등록된 교수자 계정이 아닙니다: ${email}).`);
      }
    } catch (err) {
      console.error('Google Sign-In error:', err);
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/unauthorized-domain' || err.code === 'auth/operation-not-allowed') {
        setAuthError('현재 환경에서 Google 로그인 팝업이 제한되었습니다. 아래 테스트 입장을 사용해 보세요.');
      } else if (err.code !== 'auth/popup-closed-by-user') {
        setAuthError('Google 로그인 중 오류가 발생했습니다. 다시 시도해 주세요.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDemoProfessorLogin = () => {
    const sampleProf = AUTHORIZED_PROFESSOR_EMAILS[0];
    setDemoProfessorEmail(sampleProf);
    setAuthError('');
    setAuthModalOpen(false);
    setActiveTab('dashboard');
    showToast('미리보기용 교수자 모드로 입장했습니다.');
  };

  const handleSignOut = async () => {
    try {
      setDemoProfessorEmail(null);
      setActiveTab('student');
      setAuthModalOpen(false);
      setAuthError('');
      setSelectedCourse('');
      setSelectedGroupId('');
      setSelectedStudentName('');
      if (isGoogleUser) {
        await signOut(auth);
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      }
      showToast('로그아웃되었습니다.');
    } catch (err) {
      console.error('Sign-out error:', err);
      showToast('로그아웃 중 오류가 발생했습니다.', 'error');
    }
  };

  const firestoreRulesSnippet = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isProfessor() {
      return request.auth != null &&
        request.auth.token.email in [
          ${AUTHORIZED_PROFESSOR_EMAILS.map(e => `'${e}'`).join(',\n          ')}
        ];
    }

    function isGoogleUser() {
      return request.auth != null &&
        request.auth.token.email != null;
    }

    match /artifacts/{appId}/public/data/peer_groups/{groupId} {
      allow read: if request.auth != null;
      allow write: if isProfessor();
    }

    match /artifacts/{appId}/public/data/peer_evaluations/{evalId} {
      allow create: if isGoogleUser()
        && request.resource.data.submitterUid == request.auth.uid;

      allow update: if isProfessor() || (
        isGoogleUser()
        && resource.data.submitterUid == request.auth.uid
        && request.resource.data.submitterUid == request.auth.uid
      );

      allow read, delete: if isProfessor();
    }
  }
}`;

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesSnippet);
      showToast('Firestore 보안 규칙이 복사되었습니다.');
    } catch {
      showToast('복사에 실패했습니다. 직접 선택해 복사해 주세요.', 'error');
    }
  };

  // --- 1. Authentication ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Auth error:', err);
        showToast('인증에 실패했습니다.', 'error');
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // --- 2. Firestore Realtime Listeners ---
  useEffect(() => {
    if (!user) return;

    const groupsCol = collection(db, 'artifacts', appId, 'public', 'data', 'peer_groups');
    const evalsCol = collection(db, 'artifacts', appId, 'public', 'data', 'peer_evaluations');

    const unsubGroups = onSnapshot(
      groupsCol,
      async (snapshot) => {
        if (snapshot.empty) {
          const loaded = [];
          for (const g of SAMPLE_GROUPS) {
            await setDoc(doc(groupsCol, g.id), g);
            loaded.push(g);
          }
          setGroups(loaded);
        } else {
          const loaded = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
          loaded.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
          setGroups(loaded);
        }
        setLoading(false);
      },
      (err) => {
        console.error('Groups snapshot error:', err);
        showToast('조 정보를 불러오는데 실패했습니다.', 'error');
        setLoading(false);
      }
    );

    let unsubEvals = () => {};
    if (isAuthorizedProfessor) {
      unsubEvals = onSnapshot(
        evalsCol,
        (snapshot) => {
          const loaded = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
          setEvaluations(loaded);
        },
        (err) => {
          console.error('Evaluations snapshot error:', err);
          showToast('평가 데이터를 불러오는데 실패했습니다.', 'error');
        }
      );
    } else {
      setEvaluations([]);
    }

    return () => {
      unsubGroups();
      unsubEvals();
    };
  }, [user, isAuthorizedProfessor]);

  // Derived Course Lists
  const courseList = useMemo(() => {
    const set = new Set();
    groups.forEach(g => set.add(getCourseName(g)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'));
  }, [groups]);

  const studentFilteredGroups = useMemo(() => {
    if (!selectedCourse) return [];
    return groups.filter(g => getCourseName(g) === selectedCourse);
  }, [groups, selectedCourse]);

  const selectedGroup = useMemo(
    () => groups.find(g => g.id === selectedGroupId),
    [groups, selectedGroupId]
  );

  const peersToEvaluate = useMemo(() => {
    if (!selectedGroup || !selectedStudentName) return [];
    return (selectedGroup.members || []).filter(m => m !== selectedStudentName);
  }, [selectedGroup, selectedStudentName]);

  useEffect(() => {
    if (!selectedGroupId || !selectedStudentName) {
      setScores({});
      setComments({});
      setIsUpdating(false);
      setSubmitted(false);
      return;
    }

    const evalDocId = `${selectedGroupId}_${selectedStudentName}`;
    const existing = evaluations.find(e => e.id === evalDocId);

    if (existing) {
      const normalized = {};
      peersToEvaluate.forEach(p => {
        normalized[p] = normalizeScoreObj(existing.scores?.[p]);
      });
      setScores(normalized);
      setComments(existing.comments || {});
      setIsUpdating(true);
    } else {
      const initialScores = {};
      const initialComments = {};
      peersToEvaluate.forEach(p => {
        initialScores[p] = { ...DEFAULT_PEER_SCORE };
        initialComments[p] = '';
      });
      setScores(initialScores);
      setComments(initialComments);
      setIsUpdating(false);
    }
    setSubmitted(false);
  }, [selectedGroupId, selectedStudentName, evaluations, peersToEvaluate.length]);

  const handleQuestionScoreChange = (peerName, questionId, value) => {
    setScores(prev => ({
      ...prev,
      [peerName]: {
        ...normalizeScoreObj(prev[peerName]),
        [questionId]: value
      }
    }));
  };

  const handleSubmitEvaluation = async (e) => {
    e.preventDefault();
    if (!isGoogleUser || !selectedGroupId || !selectedStudentName) {
      showToast('Google 로그인 후 제출할 수 있습니다.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const evalDocId = `${selectedGroupId}_${selectedStudentName}`;
      const evalRef = doc(db, 'artifacts', appId, 'public', 'data', 'peer_evaluations', evalDocId);

      const cleanScores = {};
      const cleanComments = {};
      peersToEvaluate.forEach(p => {
        cleanScores[p] = normalizeScoreObj(scores[p]);
        cleanComments[p] = (comments[p] || '').trim();
      });

      await setDoc(evalRef, {
        groupId: selectedGroupId,
        groupName: selectedGroup.name,
        course: getCourseName(selectedGroup),
        evaluator: selectedStudentName,
        submitterUid: user.uid,
        submitterEmail: user.email,
        scores: cleanScores,
        comments: cleanComments,
        updatedAt: Date.now()
      });

      setSubmitted(true);
      showToast(isUpdating ? '평가가 성공적으로 수정되었습니다.' : '평가가 성공적으로 제출되었습니다!');
    } catch (err) {
      console.error('Submit error:', err);
      if (err.code === 'permission-denied') {
        showToast('이미 다른 Google 계정으로 제출된 이름입니다. 본인이 처음 제출한 계정으로만 수정할 수 있습니다.', 'error');
      } else {
        showToast('제출 중 오류가 발생했습니다.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleQuickTag = (peerName, tag) => {
    const current = comments[peerName] || '';
    if (current.includes(tag)) {
      const updated = current
        .split(',')
        .map(s => s.trim())
        .filter(s => s && s !== tag)
        .join(', ');
      setComments(prev => ({ ...prev, [peerName]: updated }));
    } else {
      const updated = current ? `${current}, ${tag}` : tag;
      setComments(prev => ({ ...prev, [peerName]: updated }));
    }
  };

  // --- Dashboard Analytics ---
  const dashboardStats = useMemo(() => {
    let totalStudents = 0;
    let totalSubmitted = 0;
    const allStudentTotalAvgs = [];

    const filteredGroups = dashboardCourseFilter === 'ALL'
      ? groups
      : groups.filter(g => getCourseName(g) === dashboardCourseFilter);

    const groupDetails = filteredGroups.map(group => {
      const members = group.members || [];
      totalStudents += members.length;

      const groupEvals = evaluations.filter(e => e.groupId === group.id);
      const memberStats = members.map(member => {
        const mySubmission = groupEvals.find(e => e.evaluator === member);
        const hasSubmitted = Boolean(mySubmission);
        if (hasSubmitted) totalSubmitted++;

        const receivedScoreObjs = [];
        const receivedFeedbacks = [];

        groupEvals.forEach(ev => {
          if (ev.evaluator !== member && ev.scores && ev.scores[member] !== undefined) {
            const sObj = normalizeScoreObj(ev.scores[member]);
            const total = getScoreTotal(sObj);
            receivedScoreObjs.push(sObj);
            receivedFeedbacks.push({
              scores: sObj,
              total,
              comment: (ev.comments && ev.comments[member]) ? ev.comments[member] : ''
            });
          }
        });

        const count = receivedScoreObjs.length;
        const avgQ = count > 0
          ? {
              q1: receivedScoreObjs.reduce((sum, s) => sum + s.q1, 0) / count,
              q2: receivedScoreObjs.reduce((sum, s) => sum + s.q2, 0) / count,
              q3: receivedScoreObjs.reduce((sum, s) => sum + s.q3, 0) / count,
              q4: receivedScoreObjs.reduce((sum, s) => sum + s.q4, 0) / count
            }
          : null;

        const avgTotal = avgQ ? (avgQ.q1 + avgQ.q2 + avgQ.q3 + avgQ.q4) : null;
        if (avgTotal !== null) {
          allStudentTotalAvgs.push(avgTotal);
        }

        return {
          name: member,
          hasSubmitted,
          submitterEmail: mySubmission?.submitterEmail || '',
          receivedCount: count,
          avgQ,
          avgTotal,
          feedbacks: receivedFeedbacks
        };
      });

      return { ...group, memberStats };
    });

    const completionRate = totalStudents > 0
      ? Math.round((totalSubmitted / totalStudents) * 100)
      : 0;

    const overallAverage = allStudentTotalAvgs.length > 0
      ? allStudentTotalAvgs.reduce((a, b) => a + b, 0) / allStudentTotalAvgs.length
      : null;

    return {
      totalStudents,
      totalSubmitted,
      completionRate,
      overallAverage,
      groupDetails
    };
  }, [groups, evaluations, dashboardCourseFilter]);

  // --- CSV Export ---
  const handleExportCSV = () => {
    const headers = [
      '과목명',
      '조 이름',
      '학생 이름',
      '제출 여부',
      '제출자 Google 계정',
      '받은 평가 수',
      'Q1 평균 (참여 및 책임/5)',
      'Q2 평균 (기여 및 문제해결/5)',
      'Q3 평균 (소통 및 협력/5)',
      'Q4 평균 (주도성 및 팀 지원/5)',
      '총점 평균 (20점 만점)',
      '익명 피드백 및 점수 내역'
    ];
    const rows = [headers];

    dashboardStats.groupDetails.forEach(group => {
      group.memberStats.forEach(m => {
        const q1 = m.avgQ ? m.avgQ.q1.toFixed(2) : '-';
        const q2 = m.avgQ ? m.avgQ.q2.toFixed(2) : '-';
        const q3 = m.avgQ ? m.avgQ.q3.toFixed(2) : '-';
        const q4 = m.avgQ ? m.avgQ.q4.toFixed(2) : '-';
        const total = m.avgTotal !== null ? m.avgTotal.toFixed(2) : '-';
        const commentText = m.feedbacks
          .map(f => `[총 ${f.total}점 (Q1:${f.scores.q1},Q2:${f.scores.q2},Q3:${f.scores.q3},Q4:${f.scores.q4})] ${f.comment || '(코멘트 없음)'}`)
          .join(' | ');
        rows.push([
          getCourseName(group),
          group.name,
          m.name,
          m.hasSubmitted ? '제출 완료' : '미제출',
          m.submitterEmail || '-',
          m.receivedCount,
          q1,
          q2,
          q3,
          q4,
          total,
          commentText
        ]);
      });
    });

    const csvContent = '\uFEFF' + rows
      .map(r => r.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const courseLabel = dashboardCourseFilter === 'ALL' ? '전체' : dashboardCourseFilter;
    link.download = `조별_상호평가_${courseLabel}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('CSV 파일이 다운로드되었습니다.');
  };

  // --- Group Management Actions ---
  const handleAddGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim() || !user) return;
    const course = newGroupCourse.trim() || DEFAULT_COURSE;
    try {
      const id = `group-${Date.now()}`;
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'peer_groups', id), {
        id,
        course,
        name: newGroupName.trim(),
        members: []
      });
      setNewGroupName('');
      showToast(`[${course}] 새 조가 추가되었습니다.`);
    } catch {
      showToast('조 추가에 실패했습니다.', 'error');
    }
  };

  const handleDeleteGroup = (group) => {
    setConfirmModal({
      title: '조 삭제',
      message: `'${group.name}'을(를) 삭제하시겠습니까?`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'peer_groups', group.id));
          showToast('조가 삭제되었습니다.');
        } catch {
          showToast('조 삭제에 실패했습니다.', 'error');
        }
        setConfirmModal(null);
      }
    });
  };

  const handleAddMember = async (group) => {
    const raw = (newMemberInputs[group.id] || '').trim();
    if (!raw || !user) return;

    const namesToAdd = raw.split(',').map(s => s.trim()).filter(Boolean);
    const updatedMembers = Array.from(new Set([...(group.members || []), ...namesToAdd]));

    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'peer_groups', group.id), {
        ...group,
        members: updatedMembers
      });
      setNewMemberInputs(prev => ({ ...prev, [group.id]: '' }));
      showToast(`${namesToAdd.length}명의 학생이 추가되었습니다.`);
    } catch {
      showToast('학생 추가에 실패했습니다.', 'error');
    }
  };

  const handleRemoveMember = async (group, memberName) => {
    try {
      const updatedMembers = (group.members || []).filter(m => m !== memberName);
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'peer_groups', group.id), {
        ...group,
        members: updatedMembers
      });
      showToast(`${memberName} 학생이 삭제되었습니다.`);
    } catch {
      showToast('학생 삭제에 실패했습니다.', 'error');
    }
  };

  // --- CSV Bulk Group & Student Import ---
  const handleDownloadSampleCSV = () => {
    const sampleRows = [
      ['과목명', '조 이름', '학생 이름'],
      ['알고리즘', '1조', '김민수'],
      ['알고리즘', '1조', '이서연'],
      ['웹프로그래밍', '1조', '정우성'],
      ['웹프로그래밍', '1조', '강하늘']
    ];
    const csvContent = '\uFEFF' + sampleRows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '조별_학생명단_양식.csv';
    link.click();
    URL.revokeObjectURL(url);
    showToast('CSV 양식 파일이 다운로드되었습니다.');
  };

  const handleImportCSV = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    e.target.value = '';

    setCsvUploading(true);
    try {
      const text = await file.text();
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        showToast('CSV 파일이 비어 있습니다.', 'error');
        return;
      }

      const groupMap = {};
      lines.forEach((line, idx) => {
        const cols = line
          .split(',')
          .map(col => col.trim().replace(/^"|"$/g, '').trim());

        let courseName = DEFAULT_COURSE;
        let groupName = '';
        let studentName = '';

        if (cols.length >= 3) {
          courseName = cols[0] || DEFAULT_COURSE;
          groupName = cols[1];
          studentName = cols[2];
        } else {
          groupName = cols[0];
          studentName = cols[1];
        }

        if (!groupName || !studentName) return;
        if (
          idx === 0 &&
          (courseName === '과목명' ||
            courseName === '수업명' ||
            groupName === '조 이름' ||
            groupName === '조' ||
            groupName.toLowerCase() === 'group')
        ) {
          return;
        }

        const key = `${courseName}||${groupName}`;
        if (!groupMap[key]) {
          groupMap[key] = { course: courseName, name: groupName, members: [] };
        }
        if (!groupMap[key].members.includes(studentName)) {
          groupMap[key].members.push(studentName);
        }
      });

      const importedKeys = Object.keys(groupMap);
      if (importedKeys.length === 0) {
        showToast('유효한 데이터(과목명, 조 이름, 학생 이름)를 찾지 못했습니다.', 'error');
        return;
      }

      const batch = writeBatch(db);
      const groupsCol = collection(db, 'artifacts', appId, 'public', 'data', 'peer_groups');
      let addedGroupCount = 0;
      let addedStudentCount = 0;

      importedKeys.forEach((key, idx) => {
        const { course, name: gName, members: incomingMembers } = groupMap[key];
        const existingGroup = groups.find(
          g => getCourseName(g) === course && g.name === gName
        );

        if (existingGroup) {
          const mergedMembers = Array.from(new Set([...(existingGroup.members || []), ...incomingMembers]));
          addedStudentCount += mergedMembers.length - (existingGroup.members || []).length;
          batch.set(doc(groupsCol, existingGroup.id), {
            ...existingGroup,
            course,
            members: mergedMembers
          });
        } else {
          const newId = `group-${Date.now()}-${idx}`;
          addedGroupCount++;
          addedStudentCount += incomingMembers.length;
          batch.set(doc(groupsCol, newId), {
            id: newId,
            course,
            name: gName,
            members: incomingMembers
          });
        }
      });

      await batch.commit();
      showToast(`CSV 등록 완료: 새 조 ${addedGroupCount}개, 학생 ${addedStudentCount}명 추가됨`);
    } catch (err) {
      console.error('CSV import error:', err);
      showToast('CSV 파일을 읽는 중 오류가 발생했습니다.', 'error');
    } finally {
      setCsvUploading(false);
    }
  };

  const handleResetSampleData = () => {
    setConfirmModal({
      title: '샘플 데이터 초기화',
      message: '현재 조/학생 구성을 기본 샘플 데이터로 되돌리시겠습니까? 기존 평가 기록도 함께 초기화됩니다.',
      onConfirm: async () => {
        try {
          const batch = writeBatch(db);
          groups.forEach(g => batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'peer_groups', g.id)));
          evaluations.forEach(e => batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'peer_evaluations', e.id)));
          SAMPLE_GROUPS.forEach(g => batch.set(doc(db, 'artifacts', appId, 'public', 'data', 'peer_groups', g.id), g));
          await batch.commit();
          setSelectedGroupId('');
          setSelectedStudentName('');
          showToast('초기화되었습니다.');
        } catch {
          showToast('초기화에 실패했습니다.', 'error');
        }
        setConfirmModal(null);
      }
    });
  };

  const handleClearEvaluations = () => {
    setConfirmModal({
      title: '모든 평가 기록 삭제',
      message: '학생들이 제출한 모든 평가 점수와 코멘트를 삭제하시겠습니까? 조/학생 명단은 유지됩니다.',
      onConfirm: async () => {
        try {
          const batch = writeBatch(db);
          evaluations.forEach(e => {
            batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'peer_evaluations', e.id));
          });
          await batch.commit();
          setSelectedGroupId('');
          setSelectedStudentName('');
          showToast('모든 평가 기록이 삭제되었습니다.');
        } catch (err) {
          console.error('Clear evaluations error:', err);
          showToast('평가 기록 삭제에 실패했습니다.', 'error');
        }
        setConfirmModal(null);
      }
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">데이터를 불러오는 중입니다...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 leading-tight">
                조별 팀원 상호평가 시스템
              </h1>
              <p className="text-xs text-slate-500">
                본인을 제외한 조원 평가 및 실시간 집계
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-2 self-start sm:self-auto w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setActiveTab('student')}
                className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'student'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                학생 평가
              </button>

              {isAuthorizedProfessor && (
                <>
                  <button
                    onClick={() => setActiveTab('dashboard')}
                    className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
                      activeTab === 'dashboard'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" />
                    결과 대시보드
                  </button>
                  <button
                    onClick={() => setActiveTab('manage')}
                    className={`flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
                      activeTab === 'manage'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                    조/학생 관리
                  </button>
                </>
              )}
            </div>

            {isAuthorizedProfessor ? (
              <div className="flex items-center gap-2 pl-1">
                <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="max-w-[160px] truncate">{activeProfessorEmail}</span>
                  {demoProfessorEmail && (
                    <span className="text-[10px] bg-emerald-200/70 px-1.5 py-0.5 rounded font-bold">미리보기</span>
                  )}
                </div>
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  로그아웃
                </button>
              </div>
            ) : isGoogleUser ? (
              <div className="flex items-center gap-2 pl-1">
                <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold">
                  <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="max-w-[160px] truncate">{user.email}</span>
                </div>
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  로그아웃
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setAuthError('');
                  setAuthModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:text-indigo-700 hover:border-indigo-200 hover:bg-indigo-50/50 transition"
              >
                <Lock className="w-3.5 h-3.5" />
                교수자 로그인
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 mt-6">
        {activeTab === 'student' && (
          <div className="max-w-2xl mx-auto">
            {!isGoogleUser ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
                <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 mb-2">
                  Google 계정 로그인 후 평가에 참여하세요
                </h2>
                <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                  대리 제출 및 타인 평가 덮어쓰기를 방지하기 위해 <strong>개인 Google 계정</strong> 로그인을 진행합니다.<br />
                  평가 점수는 다른 학생에게 절대 공개되지 않으며, <strong>본인이 제출한 평가만 수정</strong>할 수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={handleStudentGoogleSignIn}
                  disabled={studentAuthLoading}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:bg-indigo-400 transition shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {studentAuthLoading ? '로그인 중...' : 'Google 계정으로 로그인하기'}
                </button>
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm mb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs flex items-center justify-center font-bold">1</span>
                      본인의 과목, 소속 조, 이름을 선택하세요
                    </h2>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full self-start sm:self-auto">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {user.email}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">과목(수업)</label>
                      <select
                        value={selectedCourse}
                        onChange={(e) => {
                          setSelectedCourse(e.target.value);
                          setSelectedGroupId('');
                          setSelectedStudentName('');
                        }}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      >
                        <option value="">과목을 선택하세요</option>
                        {courseList.map(course => (
                          <option key={course} value={course}>{course}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">소속 조</label>
                      <select
                        value={selectedGroupId}
                        onChange={(e) => {
                          setSelectedGroupId(e.target.value);
                          setSelectedStudentName('');
                        }}
                        disabled={!selectedCourse}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      >
                        <option value="">조를 선택하세요</option>
                        {studentFilteredGroups.map(g => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.members?.length || 0}명)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">본인 이름</label>
                      <select
                        value={selectedStudentName}
                        onChange={(e) => setSelectedStudentName(e.target.value)}
                        disabled={!selectedGroupId}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      >
                        <option value="">이름을 선택하세요</option>
                        {(selectedGroup?.members || []).map(member => (
                          <option key={member} value={member}>{member}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {isUpdating && !submitted && (
                    <div className="mt-4 flex items-center gap-2 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      이미 제출한 평가 기록이 있습니다. 점수를 수정한 후 다시 저장할 수 있습니다.
                    </div>
                  )}
                </div>

                {submitted ? (
                  <div className="bg-white rounded-2xl border border-emerald-200 p-8 text-center shadow-sm">
                    <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                      <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mb-2">
                      평가가 {isUpdating ? '수정' : '제출'}되었습니다!
                    </h3>
                    <p className="text-sm text-slate-600 mb-6">
                      <strong>{selectedGroup?.name} {selectedStudentName}</strong>님의 팀원 상호평가가 안전하게 저장되었습니다.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                      <button
                        onClick={() => setSubmitted(false)}
                        className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 transition"
                      >
                        평가 내용 수정하기
                      </button>
                      {isAuthorizedProfessor && (
                        <button
                          onClick={() => setActiveTab('dashboard')}
                          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition flex items-center justify-center gap-1.5"
                        >
                          결과 대시보드 보기 <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  selectedGroupId && selectedStudentName && (
                    <form onSubmit={handleSubmitEvaluation} className="space-y-4">
                      <div className="flex items-center justify-between px-1">
                        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs flex items-center justify-center font-bold">2</span>
                          본인을 제외한 팀원 평가 ({peersToEvaluate.length}명)
                        </h2>
                        <span className="text-xs text-slate-500">문항당 1~5점 (총 20점 만점)</span>
                      </div>

                      <div className="bg-white rounded-2xl border border-indigo-100 p-4 shadow-sm">
                        <p className="text-xs font-bold text-indigo-800 mb-2.5 flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 fill-indigo-600 text-indigo-600" />
                          5점 척도 평가 가이드라인
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                          {SCALE_GUIDELINES.map(g => (
                            <div key={g.score} className={`rounded-xl border px-2.5 py-2 text-center ${g.color}`}>
                              <div className="text-xs font-extrabold">{g.score}점 · {g.label}</div>
                              <div className="text-[11px] opacity-90 mt-0.5 leading-tight">{g.desc}</div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {peersToEvaluate.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
                          평가할 다른 팀원이 없습니다.
                        </div>
                      ) : (
                        peersToEvaluate.map((peer) => {
                          const peerScore = normalizeScoreObj(scores[peer]);
                          const totalPeerScore = getScoreTotal(peerScore);
                          return (
                            <div key={peer} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
                              <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-sm">
                                    {peer.slice(0, 1)}
                                  </div>
                                  <div>
                                    <h3 className="text-base font-bold text-slate-900">{peer}</h3>
                                    <p className="text-xs text-slate-500">{selectedGroup?.name}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 bg-indigo-50 text-indigo-700 px-3.5 py-1.5 rounded-full font-bold text-sm">
                                  <Star className="w-4 h-4 fill-indigo-600 text-indigo-600" />
                                  총 {totalPeerScore} / 20점
                                </div>
                              </div>

                              <div className="space-y-4 mb-5">
                                {EVALUATION_QUESTIONS.map((q, idx) => {
                                  const val = peerScore[q.id];
                                  const scaleLabel = getScaleLabel(val);
                                  return (
                                    <div key={q.id} className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-2.5">
                                        <div className="leading-snug">
                                          <span className="inline-block text-[11px] font-bold text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-md mr-2 mb-1">
                                            {q.short} · {q.category}
                                          </span>
                                          <p className="text-sm font-semibold text-slate-800">
                                            <span className="text-indigo-600 font-bold mr-1.5">{idx + 1}.</span>
                                            {q.label}
                                          </p>
                                        </div>
                                        <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 bg-white border border-indigo-200 px-2.5 py-1 rounded-full shrink-0 self-end sm:self-start">
                                          {val} / 5점
                                          <span className="text-slate-400">·</span>
                                          <span>{scaleLabel}</span>
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-5 gap-2">
                                        {[1, 2, 3, 4, 5].map(num => (
                                          <button
                                            key={num}
                                            type="button"
                                            onClick={() => handleQuestionScoreChange(peer, q.id, num)}
                                            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 border transition ${
                                              val === num
                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50 hover:border-indigo-200'
                                            }`}
                                          >
                                            <Star className={`w-3.5 h-3.5 ${val >= num ? (val === num ? 'fill-white text-white' : 'fill-amber-400 text-amber-400') : 'text-slate-300'}`} />
                                            {num}점
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="mb-3">
                                <p className="text-xs font-medium text-slate-500 mb-2">간편 태그 선택 (선택)</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {QUICK_TAGS.map(tag => {
                                    const active = (comments[peer] || '').includes(tag);
                                    return (
                                      <button
                                        key={tag}
                                        type="button"
                                        onClick={() => toggleQuickTag(peer, tag)}
                                        className={`text-xs px-2.5 py-1 rounded-full border transition ${
                                          active
                                            ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                        }`}
                                      >
                                        {tag}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <input
                                type="text"
                                placeholder="간단한 코멘트를 입력하세요 (기여도, 소통, 성실성 등 - 익명 처리)"
                                value={comments[peer] || ''}
                                onChange={(e) => setComments(prev => ({ ...prev, [peer]: e.target.value }))}
                                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                          );
                        })
                      )}

                      {peersToEvaluate.length > 0 && (
                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-3.5 rounded-xl bg-indigo-600 text-white font-bold text-base shadow-md hover:bg-indigo-700 disabled:bg-indigo-400 transition"
                        >
                          {submitting
                            ? '저장 중...'
                            : isUpdating
                              ? '평가 수정 완료'
                              : '평가 제출하기'}
                        </button>
                      )}
                    </form>
                  )
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'dashboard' && isAuthorizedProfessor && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-700">과목 필터:</span>
                <select
                  value={dashboardCourseFilter}
                  onChange={(e) => setDashboardCourseFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">전체 과목 보기</option>
                  {courseList.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <button
                onClick={handleExportCSV}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-sm"
              >
                <Download className="w-4 h-4" />
                CSV / Excel 다운로드
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500 mb-1">전체 학생 수</p>
                <p className="text-3xl font-extrabold text-slate-900">{dashboardStats.totalStudents}명</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500 mb-1">평가 제출 완료</p>
                <p className="text-3xl font-extrabold text-emerald-600">{dashboardStats.totalSubmitted}명</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-sm font-medium text-slate-500">전체 제출률</p>
                  <span className="text-sm font-bold text-indigo-600">{dashboardStats.completionRate}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-3 mt-2 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-3 rounded-full transition-all duration-500"
                    style={{ width: `${dashboardStats.completionRate}%` }}
                  />
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500 mb-1">전체 평균 총점</p>
                <p className="text-3xl font-extrabold text-indigo-600">
                  {dashboardStats.overallAverage !== null ? dashboardStats.overallAverage.toFixed(2) : '-'}
                  <span className="text-sm font-semibold text-slate-400 ml-1">/ 20</span>
                </p>
              </div>
            </div>

            <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {EVALUATION_QUESTIONS.map(q => (
                <div key={q.id} className="flex items-start gap-1.5">
                  <span className="font-bold text-indigo-700 shrink-0">{q.short} ({q.category}):</span>
                  <span>{q.label} (5점 만점)</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">조별 평가 현황 및 문항별 평균 점수</h2>
            </div>

            <div className="space-y-5">
              {dashboardStats.groupDetails.map(group => (
                <div key={group.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700">
                        {getCourseName(group)}
                      </span>
                      <h3 className="font-bold text-slate-900">{group.name}</h3>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      제출 {group.memberStats.filter(m => m.hasSubmitted).length} / {group.memberStats.length}명
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-white border-b border-slate-100 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-4 py-3 font-semibold">학생 이름</th>
                          <th className="px-4 py-3 font-semibold">제출 여부</th>
                          <th className="px-4 py-3 font-semibold">평가 수</th>
                          <th className="px-3 py-3 font-semibold text-center">Q1<span className="block text-[10px] font-normal text-slate-400">참여/책임</span></th>
                          <th className="px-3 py-3 font-semibold text-center">Q2<span className="block text-[10px] font-normal text-slate-400">기여/문제해결</span></th>
                          <th className="px-3 py-3 font-semibold text-center">Q3<span className="block text-[10px] font-normal text-slate-400">소통/협력</span></th>
                          <th className="px-3 py-3 font-semibold text-center">Q4<span className="block text-[10px] font-normal text-slate-400">주도성/지원</span></th>
                          <th className="px-4 py-3 font-semibold text-center">총점 평균</th>
                          <th className="px-4 py-3 font-semibold text-right">익명 피드백</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.memberStats.map(member => (
                          <tr key={member.name} className="hover:bg-slate-50 transition">
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="font-bold text-slate-900">{member.name}</div>
                              {member.submitterEmail && (
                                <div className="text-[11px] text-slate-400 font-normal">{member.submitterEmail}</div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {member.hasSubmitted ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> 제출 완료
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                  <Clock className="w-3.5 h-3.5" /> 미제출
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">{member.receivedCount}건</td>
                            <td className="px-3 py-3.5 text-center font-medium text-slate-700">
                              {member.avgQ ? member.avgQ.q1.toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-3.5 text-center font-medium text-slate-700">
                              {member.avgQ ? member.avgQ.q2.toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-3.5 text-center font-medium text-slate-700">
                              {member.avgQ ? member.avgQ.q3.toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-3.5 text-center font-medium text-slate-700">
                              {member.avgQ ? member.avgQ.q4.toFixed(1) : '-'}
                            </td>
                            <td className="px-4 py-3.5 text-center whitespace-nowrap">
                              {member.avgTotal !== null ? (
                                <span className="inline-flex items-center gap-1 font-extrabold text-indigo-700 text-base">
                                  {member.avgTotal.toFixed(2)}
                                  <span className="text-xs font-normal text-slate-400">/ 20</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">집계 전</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <button
                                onClick={() => setFeedbackModal({
                                  groupName: group.name,
                                  studentName: member.name,
                                  feedbacks: member.feedbacks
                                })}
                                disabled={member.feedbacks.length === 0}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                  member.feedbacks.length > 0
                                    ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                    : 'bg-slate-50 text-slate-300 cursor-not-allowed'
                                }`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                보기 ({member.feedbacks.length})
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'manage' && isAuthorizedProfessor && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">조/학생 명단 및 데이터 관리</h2>
                <p className="text-xs text-slate-500 mt-0.5">학생 이름을 쉼표(,)로 구분해 한 번에 여러 명 추가할 수 있습니다.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleClearEvaluations}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  평가 기록만 비우기
                </button>
                <button
                  onClick={handleResetSampleData}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  샘플 데이터로 초기화
                </button>
              </div>
            </div>

            <form onSubmit={handleAddGroup} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="과목명 (예: 알고리즘)"
                value={newGroupCourse}
                onChange={(e) => setNewGroupCourse(e.target.value)}
                className="sm:w-48 rounded-xl border border-slate-300 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="text"
                placeholder="새 조 이름 입력 (예: 1조)"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                조 추가
              </button>
            </form>

            <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-indigo-600" />
                  CSV 파일로 과목/조/학생 일괄 등록
                </h3>
                <p className="text-xs text-indigo-800/80 mt-1">
                  <strong>과목명, 조 이름, 학생 이름</strong> 세 열(또는 기존 2열)로 구성된 CSV 파일을 올리면 자동으로 분류·병합됩니다.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadSampleCSV}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-xs font-semibold hover:bg-indigo-50 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV 양식 다운로드
                </button>
                <label className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition cursor-pointer shadow-sm">
                  <Upload className="w-3.5 h-3.5" />
                  {csvUploading ? '업로드 중...' : 'CSV 파일 선택'}
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleImportCSV}
                    disabled={csvUploading}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600">목록 필터:</span>
              <select
                value={manageCourseFilter}
                onChange={(e) => setManageCourseFilter(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">전체 과목</option>
                {courseList.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups
                .filter(g => manageCourseFilter === 'ALL' || getCourseName(g) === manageCourseFilter)
                .map(group => (
                  <div key={group.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col">
                    <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {getCourseName(group)}
                        </span>
                        <h3 className="font-bold text-slate-900">{group.name}</h3>
                      </div>
                      <button
                        onClick={() => handleDeleteGroup(group)}
                        className="text-slate-400 hover:text-red-600 p-1 rounded-lg transition"
                        title="조 삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 mb-4 flex-1">
                      {(group.members || []).length === 0 ? (
                        <p className="text-xs text-slate-400">등록된 학생이 없습니다.</p>
                      ) : (
                        (group.members || []).map(member => (
                          <span
                            key={member}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-800 text-xs font-semibold"
                          >
                            {member}
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(group, member)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>

                    <div className="flex gap-2 mt-auto">
                      <input
                        type="text"
                        placeholder="이름 추가 (예: 홍길동, 김철수)"
                        value={newMemberInputs[group.id] || ''}
                        onChange={(e) => setNewMemberInputs(prev => ({ ...prev, [group.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddMember(group);
                          }
                        }}
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddMember(group)}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 transition shrink-0"
                      >
                        추가
                      </button>
                    </div>
                  </div>
                ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setShowRulesGuide(prev => !prev)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Firebase 보안 규칙 설정 가이드</h3>
                    <p className="text-xs text-slate-500">교수자 이메일만 결과를 조회·삭제하고, 학생은 본인이 처음 제출한 평가만 수정할 수 있도록 규칙을 설정하세요.</p>
                  </div>
                </div>
                {showRulesGuide ? (
                  <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                )}
              </button>

              {showRulesGuide && (
                <div className="px-5 pb-5 border-t border-slate-100 pt-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-600">
                      Firebase 콘솔 &gt; <strong>Firestore Database</strong> &gt; <strong>규칙(Rules)</strong> 탭에 아래 코드를 붙여넣고 게시하세요.
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyRules}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      규칙 복사
                    </button>
                  </div>
                  <pre className="bg-slate-900 text-slate-100 text-xs p-4 rounded-xl overflow-x-auto leading-relaxed">
                    <code>{firestoreRulesSnippet}</code>
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {authModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-slate-900 leading-tight">교수자 로그인</h3>
                  <p className="text-xs text-slate-500">대시보드 및 조/학생 관리 접근</p>
                </div>
              </div>
              <button
                onClick={() => setAuthModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 mb-5 leading-relaxed">
              평가 결과 대시보드와 조/학생 관리는 <strong>사전에 등록된 교수자 Google 계정</strong>으로 로그인한 경우에만 이용할 수 있습니다.
            </p>

            {authError && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authLoading}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:bg-indigo-400 transition flex items-center justify-center gap-2 shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              {authLoading ? '로그인 확인 중...' : 'Google 계정으로 로그인'}
            </button>

            <div className="mt-4 pt-4 border-t border-slate-100">
              <p className="text-[11px] text-slate-500 mb-2 text-center">
                샌드박스 미리보기 환경에서 Google 팝업이 차단될 경우 테스트용으로 입장할 수 있습니다.
              </p>
              <button
                type="button"
                onClick={handleDemoProfessorLogin}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
              >
                미리보기용 교수자 테스트 입장 ({AUTHORIZED_PROFESSOR_EMAILS[0]})
              </button>
            </div>
          </div>
        </div>
      )}

      {feedbackModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900">{feedbackModal.studentName} 학생 피드백</h3>
                <p className="text-xs text-slate-500">{feedbackModal.groupName} · 익명 점수 및 코멘트</p>
              </div>
              <button
                onClick={() => setFeedbackModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {feedbackModal.feedbacks.map((fb, idx) => (
                <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500">익명 팀원 #{idx + 1}</span>
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                      총 {fb.total} / 20점
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                    {EVALUATION_QUESTIONS.map(q => (
                      <div key={q.id} className="bg-white border border-slate-200 rounded-lg py-1 text-center">
                        <span className="block text-[10px] text-slate-400 font-semibold">{q.short} · {q.shortCat}</span>
                        <span className="text-xs font-bold text-slate-800">{fb.scores[q.id]}점</span>
                      </div>
                    ))}
                  </div>
                  <p className={`text-sm ${fb.comment ? 'text-slate-800' : 'text-slate-400 italic'}`}>
                    {fb.comment || '작성된 코멘트가 없습니다.'}
                  </p>
                </div>
              ))}
            </div>
            <button
              onClick={() => setFeedbackModal(null)}
              className="w-full mt-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {confirmModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <h3 className="font-bold text-lg text-slate-900 mb-2">{confirmModal.title}</h3>
            <p className="text-sm text-slate-600 mb-6">{confirmModal.message}</p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                취소
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-bounce">
          <div className={`px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white flex items-center gap-2 ${
            toast.type === 'error' ? 'bg-red-600' : 'bg-slate-900'
          }`}>
            {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}