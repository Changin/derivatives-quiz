/* 과목 > 단원 > 섹션 구조 (2026 교안 기준)
 * - 단원: 교안 한 권(파일). refs 는 문항 ref 필드 앞부분(교안 이름)과 맞춰 보는 값
 * - 섹션: 교안 안의 장(Chapter/Section/번호 제목). from 은 그 섹션이 시작하는 교안 페이지
 *   (다음 섹션 from 직전 페이지까지가 범위). admin/quiz-admin.mjs classify 가 이 범위로 문항 sec 을 채운다.
 * - 문항의 sec 값은 섹션 id 와 같아야 한다 (admin check 에서 검사)
 */
window.TAXONOMY = [
  { subject: 1, units: [
    { id: '1-1', name: '선물·옵션 개요', refs: ['1과목_01', 's1_01'], pages: 62, sections: [
      { id: '1-1-1', name: '장내파생상품 개요', from: 1 },
      { id: '1-1-2', name: '선물 개요', from: 27 },
      { id: '1-1-3', name: '옵션 개요', from: 38 }
    ] },
    { id: '1-2', name: '주식관련 선물·옵션', refs: ['1과목_02', 's1_02'], pages: 154, sections: [
      { id: '1-2-1', name: '주식관련 선물', from: 1 },
      { id: '1-2-2', name: '주식관련 옵션', from: 67 }
    ] },
    { id: '1-3', name: '금리선물·옵션', refs: ['1과목_03', 's1_03'], pages: 96, sections: [
      { id: '1-3-1', name: '금리 및 채권의 기초개념', from: 1 },
      { id: '1-3-2', name: '금리선물', from: 24 },
      { id: '1-3-3', name: '금리옵션', from: 79 }
    ] },
    { id: '1-4', name: '통화선물·옵션', refs: ['1과목_04', 's1_04'], pages: 75, sections: [
      { id: '1-4-1', name: '외환과 외환시장', from: 1 },
      { id: '1-4-2', name: '선물환과 통화선물', from: 13 },
      { id: '1-4-3', name: '통화옵션', from: 61 }
    ] },
    { id: '1-5', name: '상품선물·옵션', refs: ['1과목_05', 's1_05'], pages: 29, sections: [
      { id: '1-5-1', name: '상품선물', from: 1 },
      { id: '1-5-2', name: '상품옵션', from: 23 }
    ] }
  ] },
  { subject: 2, units: [
    { id: '2-1', name: '스왑', refs: ['2과목_01', 's2_01'], pages: 116, sections: [
      { id: '2-1-1', name: '스왑의 기초', from: 1 },
      { id: '2-1-2', name: '이자율 스왑', from: 26 },
      { id: '2-1-3', name: '스왑의 가격산정과 헤징', from: 55 },
      { id: '2-1-4', name: '이자율스왑의 종류', from: 70 },
      { id: '2-1-5', name: '원화 이자율스왑 시장과 구조화 스왑', from: 80 },
      { id: '2-1-6', name: '통화스왑', from: 95 }
    ] },
    { id: '2-2', name: '기타 파생상품', refs: ['2과목_02', 's2_02'], pages: 78, sections: [
      { id: '2-2-1', name: '장외파생상품', from: 1 },
      { id: '2-2-2', name: '장외옵션', from: 8 },
      { id: '2-2-3', name: '통화관련 장외파생상품', from: 32 },
      { id: '2-2-4', name: '신용파생상품', from: 55 }
    ] },
    { id: '2-3', name: '파생결합증권', refs: ['2과목_03', 's2_03'], pages: 91, sections: [
      { id: '2-3-1', name: '파생결합증권의 개요', from: 1 },
      { id: '2-3-2', name: '주가연계증권(ELS)', from: 23 },
      { id: '2-3-3', name: '주식워런트증권(ELW)', from: 44 },
      { id: '2-3-4', name: '상장지수증권(ETN)', from: 66 }
    ] }
  ] },
  { subject: 3, units: [
    { id: '3-1', name: '리스크관리', refs: ['3과목_01', 's3_risk'], pages: 92, sections: [
      { id: '3-1-1', name: '리스크의 정의와 유형', from: 1 },
      { id: '3-1-2', name: '시장 리스크', from: 8 },
      { id: '3-1-3', name: '신용 리스크', from: 50 },
      { id: '3-1-4', name: '기타 리스크', from: 73 },
      { id: '3-1-5', name: '파생상품 리스크', from: 77 }
    ] },
    { id: '3-2', name: '영업실무', refs: ['3과목_02', 's3_sales'], pages: 73, sections: [
      { id: '3-2-1', name: '투자권유', from: 1 },
      { id: '3-2-2', name: '계좌 개설 업무', from: 14 },
      { id: '3-2-3', name: '주문의 접수 및 거래체결', from: 23 },
      { id: '3-2-4', name: '정산, 결제 및 인수도', from: 54 },
      { id: '3-2-5', name: '대용증권', from: 65 }
    ] },
    { id: '3-3', name: '직무윤리', refs: ['3과목_09', 's3_ethics'], pages: 79, sections: [
      { id: '3-3-1', name: '직무윤리 일반', from: 1 },
      { id: '3-3-2', name: '기본원칙·이해상충방지의무', from: 6 },
      { id: '3-3-3', name: '금융소비자보호의무', from: 17 },
      { id: '3-3-4', name: '본인·회사·사회에 대한 윤리', from: 50 },
      { id: '3-3-5', name: '준수절차 및 위반 시 제재', from: 65 }
    ] },
    { id: '3-4', name: '투자자분쟁예방·자금세탁방지', refs: ['3과목_10', 's3_dispute'], pages: 44, sections: [
      { id: '3-4-1', name: '분쟁예방 시스템', from: 1 },
      { id: '3-4-2', name: '개인정보보호', from: 5 },
      { id: '3-4-3', name: '준수절차 및 위반 시 제재', from: 15 },
      { id: '3-4-4', name: '분쟁조정제도', from: 21 },
      { id: '3-4-5', name: '금융투자상품 관련 분쟁', from: 27 },
      { id: '3-4-6', name: '자금세탁방지제도', from: 30 }
    ] }
  ] },
  { subject: 4, units: [
    { id: '4-1', name: '자본시장법규(금소법 포함)', refs: ['4과목 법규교안', 's4_law'], pages: 135, sections: [
      { id: '4-1-1', name: '총설', from: 1 },
      { id: '4-1-2', name: '금융투자상품 및 금융투자업', from: 4 },
      { id: '4-1-3', name: '진입규제', from: 29 },
      { id: '4-1-4', name: '건전성 규제', from: 37 },
      { id: '4-1-5', name: '공통 영업행위 규제', from: 56 },
      { id: '4-1-6', name: '투자매매·중개업자 영업행위 규제', from: 75 },
      { id: '4-1-7', name: '장외거래 및 주식 소유제한', from: 98 },
      { id: '4-1-8', name: '불공정거래행위 규제', from: 104 },
      { id: '4-1-9', name: '금융기관 검사 및 제재', from: 117 },
      { id: '4-1-10', name: '자본시장 조사업무 규정', from: 125 },
      { id: '4-1-11', name: '금융소비자보호법', from: 129 }
    ] },
    { id: '4-2', name: '금융투자협회규정', refs: ['4과목_14', 's4_kofia'], pages: 78, sections: [
      { id: '4-2-1', name: '투자권유 등', from: 1 },
      { id: '4-2-2', name: '조사분석자료 작성 및 공표', from: 11 },
      { id: '4-2-3', name: '투자광고·영업보고서 및 경영공시', from: 17 },
      { id: '4-2-4', name: '재산상 이익의 제공 및 수령', from: 28 },
      { id: '4-2-5', name: '직원채용 및 복무 기준', from: 35 },
      { id: '4-2-6', name: '신상품 보호', from: 39 },
      { id: '4-2-7', name: '계좌관리·예탁금 이용료·신용공여', from: 43 },
      { id: '4-2-8', name: '유사해외통화선물거래', from: 45 },
      { id: '4-2-9', name: '집합투자업', from: 47 },
      { id: '4-2-10', name: '금융투자전문인력과 자격시험', from: 52 },
      { id: '4-2-11', name: '증권 인수업무', from: 58 },
      { id: '4-2-12', name: '약관운용', from: 61 },
      { id: '4-2-13', name: '금융소비자보호법', from: 67 }
    ] },
    { id: '4-3', name: '한국거래소규정', refs: ['4과목_15', 's4_krx'], pages: 83, sections: [
      { id: '4-3-1', name: '거래소 파생상품시장 개요', from: 1 },
      { id: '4-3-2', name: '회원구조', from: 5 },
      { id: '4-3-3', name: '상장상품', from: 11 },
      { id: '4-3-4', name: '매매거래제도', from: 26 },
      { id: '4-3-5', name: '시장조성자', from: 38 },
      { id: '4-3-6', name: '거래증거금', from: 45 },
      { id: '4-3-7', name: '거래소와 회원 간 결제방법', from: 52 },
      { id: '4-3-8', name: '거래의 수탁', from: 59 },
      { id: '4-3-9', name: '파생상품 세제', from: 70 }
    ] }
  ] }
];
