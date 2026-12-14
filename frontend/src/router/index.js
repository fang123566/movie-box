// 路由表。视图一律懒加载（动态 import）—— 首页是主路径，
// 地图（Leaflet）与分析大屏（ECharts）不该进首包。
//
// 结构按功能清单一级模块划分：
//   首页 / 影片检索 / 类型混搭 / 足迹地图 / 影评洞察 / 电影详情 / 个人中心
//
// history 模式：dev 期 vite 自动处理 SPA fallback；
// 生产用 nginx 时需要 try_files $uri $uri/ /index.html（见 README）。
import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
    meta: { title: '首页' },
  },
  {
    path: '/search',
    name: 'search',
    component: () => import('../views/SearchView.vue'),
    meta: { title: '影片检索' },
  },
  {
    path: '/movie/:id',
    name: 'movie',
    component: () => import('../views/MovieView.vue'),
    meta: { title: '电影详情' },
  },
  {
    path: '/mix',
    name: 'mix',
    component: () => import('../views/MixView.vue'),
    meta: { title: '类型混搭' },
  },
  {
    // 足迹地图已并入影评洞察「全球版图 → 平面足迹」；旧书签仍可达。
    path: '/map',
    redirect: '/screen?room=galaxy&mode=footprint',
  },
  {
    // 院线热映榜 Top 10 在首页；点卡片进「站内采集档案」详情页。
    // 这里一律是自己的页面，不再把访客外链到数据源站点。
    path: '/nowplaying',
    redirect: '/',
  },
  {
    path: '/nowplaying/:id',
    name: 'nowplaying-detail',
    component: () => import('../views/NowPlayingView.vue'),
    meta: { title: '院线热映档案' },
  },
  // 数据分析只保留 /screen 一个入口：旧 /analytics、/insights、
  // /douban-insights 别名与精装书视图路由已全部删除，不再留第二套页面。
  // 发现页已移除（2026-10-20 用户：与其他页面冲突——热门榜/类型混搭/盲盒/足迹地图
  // 在首页与各自页面都有，且热门榜空置）。旧书签 /discover、/for-you 统一回首页。
  { path: '/discover', redirect: '/' },
  { path: '/for-you', redirect: '/' },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { title: '登录' },
  },
  {
    // 注册独立成页：没账号的人才需要注册（用户反馈两表并排对谁都是干扰）
    path: '/register',
    name: 'register',
    component: () => import('../views/RegisterView.vue'),
    meta: { title: '注册' },
  },
  {
    path: '/me',
    name: 'me',
    component: () => import('../views/MeView.vue'),
    meta: { title: '个人中心' },
  },
  {
    path: '/about',
    name: 'about',
    component: () => import('../views/AboutView.vue'),
    meta: { title: '项目说明' },
  },
  {
    path: '/bigdata',
    name: 'bigdata',
    component: () => import('../views/BigDataScreen.vue'),
    meta: { title: '电影大数据大屏', hideFooter: true },
  },
  {
    path: '/bigdata/:section',
    name: 'bigdata-detail',
    component: () => import('../views/BigDataDetailView.vue'),
    props: true,
    meta: { title: '大数据详情' },
  },
  {
    // 影评洞察 = 四间展厅（口碑星图 / 口碑排名 / 年代流向 / 口碑分歧）。
    // 大厅选门进展厅，深链 /screen?room=galaxy|rank|flow|diverge 直达。
    // 保留导航栏，只隐藏站点页脚（本页自带影评流页脚）。
    path: '/screen',
    name: 'screen',
    component: () => import('../views/UniverseScreen.vue'),
    meta: { title: '影评洞察', hideFooter: true },
  },
  // 未匹配路径回首页（检索平台没有 404 页的必要时不浪费一页）
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  const section = to.meta?.title
  document.title = section ? `${section} · 电影盒子` : '电影盒子'
})

export default router
