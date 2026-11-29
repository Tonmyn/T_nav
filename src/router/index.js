import { createRouter, createWebHistory } from 'vue-router'
import NavHomeView from '../views/NavHomeView.vue'
import TestView from '../views/TestView.vue'
import AboutView from '../views/AboutView.vue'
import PwdView from '../views/PwdView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: NavHomeView,
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('../views/AdminView.vue'),
      meta: {
        title: '管理后台 · T-Nav',
        requiresAuth: true
      }
    },
    {
      path: '/pwd',
      name: 'pwd',
      component: PwdView,
      meta: { title: '查看加密分组 · T-Nav' },
    },
    {
      path: '/about',
      name: 'about',
      component: AboutView,
      meta: { title: '关于 · T-Nav' },
    },
    {
      path: '/test',
      name: 'test',
      component: TestView,
      meta: {
        title: '环境变量测试 · T-Nav'
      }
    },
  ],
})

// 路由前置守卫
router.beforeEach((to, from, next) => {
  // 设置页面标题
  if (to.meta?.title) {
    document.title = to.meta.title
  } else {
    document.title = 'T-Nav'
  }

  next()
})

export default router
