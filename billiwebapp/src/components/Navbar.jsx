import { Navbar, Nav, NavDropdown, Container } from "react-bootstrap";
import { Link } from "react-router-dom";

import {
  BsChatDots,
  BsGear,
  BsBarChart,
  BsClipboardData,
  BsFileText,
  BsClockHistory
} from "react-icons/bs";

export default function AppNavbar() {
  return (
    <Navbar expand="lg" bg="dark" variant="dark" sticky="top" className="py-1">
      <Container>
        <Navbar.Brand as={Link} to="/" className="fw-bold">
          <BsBarChart style={{ marginRight: 6 }} />
          Billing & Coding LLM
        </Navbar.Brand>

        <Navbar.Toggle aria-controls="main-navbar" />
        <Navbar.Collapse id="main-navbar">
          <Nav className="me-auto">

            <Nav.Link as={Link} to="/">
              <BsChatDots style={{ marginRight: 4 }} />
              Chat
            </Nav.Link>

            <Nav.Link as={Link} to="/model-config">
              <BsGear style={{ marginRight: 4 }} />
              Config
            </Nav.Link>

            <NavDropdown
              title={
                <>
                  <BsClipboardData style={{ marginRight: 4 }} />
                  Evaluations
                </>
              }
              id="eval-dropdown"
              menuVariant="dark"
            >
              <NavDropdown.Header className="small">Code-Description</NavDropdown.Header>
              <NavDropdown.Item as={Link} to="/eval-code">
                <BsClipboardData style={{ marginRight: 4 }} />
                Run Code Evaluation
              </NavDropdown.Item>

              <NavDropdown.Divider />

              <NavDropdown.Header className="small">Medical Notes</NavDropdown.Header>
              <NavDropdown.Item as={Link} to="/eval-note">
                <BsFileText style={{ marginRight: 4 }} />
                Run Note Evaluation
              </NavDropdown.Item>

              <NavDropdown.Divider />

              <NavDropdown.Header className="small">History & Analysis</NavDropdown.Header>
              <NavDropdown.Item as={Link} to="/eval-history">
                <BsClockHistory style={{ marginRight: 4 }} />
                History
              </NavDropdown.Item>

              <NavDropdown.Item as={Link} to="/eval-compare">
                <BsBarChart style={{ marginRight: 4 }} />
                Compare
              </NavDropdown.Item>
            </NavDropdown>
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
