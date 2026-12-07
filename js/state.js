// 全局唯一的页面状态。
const requestedTab = new URLSearchParams(location.search).get('tab');
export const state = {
  activeTab: ['footprints', 'itinerary', 'spending', 'guide'].includes(requestedTab) ? requestedTab : 'footprints',
  tripIndex: 0,
  dayIndex: 0,
  activeExpenseId: '',
  openFolders: {},
  editor: null // 进入编辑模式后由 js/editor/ 填入
};

export const root = document.getElementById('app');
