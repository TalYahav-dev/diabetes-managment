import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Navigate, RouterProvider, createBrowserRouter } from "react-router-dom";

import App from "./App";
import "./styles.css";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import Dashboard from "./views/Dashboard";
import FoodSearch from "./views/FoodSearch";
import BGView from "./views/BGView";
import MealForm from "./views/MealForm";
import MealHistory from "./views/MealHistory";
import Settings from "./views/Settings";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "bg", element: <BGView /> },
      { path: "foods", element: <FoodSearch /> },
      { path: "meals", element: <MealHistory /> },
      { path: "meals/new", element: <MealForm /> },
      { path: "meals/:id/edit", element: <MealForm /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <Navigate replace to="/" /> }
    ]
  }
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);
