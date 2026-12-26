-- scripts/smoke-driver.lua — appended after mock + standalone; exercises the Vanta window.
local Win = BUILD_WINDOW_PLACEHOLDER
assert(Win, "window was not created")
assert(Win.Config, "missing Config")

local spec = Win.Spec
local stats = { elements = 0, registered = 0, anims = 0, fired = 0, values = 0 }

-- 1. every page + element built
for _, tab in ipairs(spec.tabs) do
	local data = Win._pages[tab.id]
	assert(data, "page missing for tab " .. tostring(tab.name))
	assert(#data.items == #tab.elements, "element count mismatch on tab " .. tostring(tab.name))
	for _, item in ipairs(data.items) do
		stats.elements = stats.elements + 1
		assert(item.frame, "element frame missing")
		assert(Win._bases[item.frame] or item.el.type == "badge", "animation base position missing for " .. tostring(item.el.type))
		if item.el.anims then for _ in ipairs(item.el.anims) do stats.anims = stats.anims + 1 end end
	end
	Win:SelectTab(tab.id)
	assert(Win._activeTab == tab.id, "SelectTab failed for " .. tostring(tab.name))
end
assert(Win._activeTab == spec.tabs[#spec.tabs].id)

-- 2. tab switch back to first (plays open animations again)
Win:SelectTab(spec.tabs[1].id)

-- 3. variable plumbing + bindings
for _, v in ipairs(spec.variables) do
	local before = Win:GetVar(v.name)
	assert(before ~= nil, "variable missing: " .. v.name)
end
if Win.Config.ui_scale ~= nil then
	Win:SetVar("ui_scale", 1.3)
	assert(Win:GetVar("ui_scale") == 1.3, "SetVar/GetVar mismatch")
	for _, tab in ipairs(spec.tabs) do
		for _, item in ipairs(Win._pages[tab.id].items) do
			if item.el.bind == "ui_scale" and item.get then
				assert(item.get() == 1.3, "bound slider did not follow SetVar")
				stats.values = stats.values + 1
			end
		end
	end
end
if Win.Config.animations_enabled ~= nil then
	Win:SetVar("animations_enabled", false)
	for _, tab in ipairs(spec.tabs) do
		for _, item in ipairs(Win._pages[tab.id].items) do
			if item.el.bind == "animations_enabled" and item.get then
				assert(item.get() == false, "bound toggle did not follow SetVar")
				stats.values = stats.values + 1
			end
		end
	end
	local got
	Win:On("test_listener", "Changed", function(v) got = v end)
	Win:_fire("test_listener", "Changed", 99)
	assert(got == 99, "On/_fire failed")
	stats.fired = stats.fired + 1
end

-- 4. callbacks: click buttons, toggle switches, type into inputs, fire keybinds
local toggled, clicked, changed, boundKey = 0, 0, 0, nil
for _, tab in ipairs(spec.tabs) do
	local data = Win._pages[tab.id]
	for _, item in ipairs(data.items) do
		local el = item.el
		if item.set then stats.registered = stats.registered + 1 end
		if el.type == "button" then
			Win:On(el.id, "Click", function() clicked = clicked + 1 end)
			MOCK.fire(item.frame, "MouseButton1Click", MOCK.input("MouseButton1"))
		elseif el.type == "toggle" then
			Win:On(el.id, "Changed", function(v)
				changed = changed + 1
				if item.el.bind then assert(Win.Config[item.el.bind] == v, "toggle binding not written: " .. tostring(item.el.bind)) end
			end)
			local before = item.get()
			MOCK.fire(item.frame, "InputBegan", MOCK.input("MouseButton1"))
			assert(item.get() == not before, "toggle state did not flip for " .. el.id)
			toggled = toggled + 1
		elseif el.type == "keybind" then
			Win:On(el.id, "Changed", function(k) boundKey = k end)
			local chip = item.frame:FindFirstChild("Chip")
			assert(chip, "keybind chip missing")
			MOCK.fire(chip, "MouseButton1Click")
			local kb = { UserInputType = Enum.UserInputType.Keyboard, KeyCode = Enum.KeyCode.G }
			local uis = game:GetService("UserInputService")
			MOCK.fire(uis, "InputBegan", kb, false)
			assert(boundKey == Enum.KeyCode.G, "keybind did not capture G (got " .. tostring(boundKey) .. ")")
			assert(Win.Config[el.bind] == Enum.KeyCode.G or not el.bind, "keybind binding not written")
		elseif el.type == "dropdown" then
			local box = item.frame:FindFirstChild("Box")
			assert(box, "dropdown box missing")
			MOCK.fire(box, "MouseButton1Click")
			local list = item.frame.Parent:FindFirstChild(el.id .. "_List")
			assert(list, "dropdown list not built")
			local scroll = list:FindFirstChildOfClass("ScrollingFrame")
			local opts = {}
			for _, c in ipairs(scroll:GetChildren()) do
				if c:IsA("TextButton") then table.insert(opts, c) end
			end
			assert(#opts >= 1, "dropdown has no option buttons")
			local picked = nil
			Win:On(el.id, "Changed", function(v) picked = v end)
			local target = opts[math.min(2, #opts)]
			MOCK.fire(target, "MouseButton1Click")
			assert(picked == tostring(el.props.options[math.min(2, #opts)]), "dropdown selection did not fire Changed (got " .. tostring(picked) .. ")")
			assert(item.get() == picked, "dropdown value mismatch")
			if el.bind then assert(Win.Config[el.bind] == picked, "dropdown binding not written") end
			stats.fired = stats.fired + 1
		elseif el.type == "colorpicker" then
			local sw = item.frame:FindFirstChild("Swatch")
			assert(sw, "colorpicker swatch missing")
			MOCK.fire(sw, "MouseButton1Click")
			local popup = item.frame.Parent:FindFirstChild(el.id .. "_Picker")
			assert(popup, "colorpicker popup did not open")
			Win:SetValue(el.id, "#ff0000")
			local c = item.get()
			assert(typeof(c) == "Color3" and math.abs(c.R - 1) < 0.01 and c.G < 0.01, "colorpicker SetValue hex failed")
			if el.bind then assert(typeof(Win.Config[el.bind]) == "Color3", "colorpicker binding not Color3") end
			stats.values = stats.values + 1
		elseif el.type == "input" or el.type == "textarea" then
			local inner = item.frame:FindFirstChild("Box")
			assert(inner, el.type .. " box missing")
			local tb = inner:FindFirstChildOfClass("TextBox")
			assert(tb, el.type .. " TextBox missing")
			tb.Text = "typed value"
			MOCK.fire(tb, "FocusLost", true)
			assert(item.get() == "typed value", el.type .. " FocusLost did not commit")
			if el.bind then assert(Win.Config[el.bind] == "typed value", el.type .. " binding not written") end
			stats.values = stats.values + 1
		elseif el.type == "slider" then
			local track = item.frame:FindFirstChildOfClass("Frame")
			assert(track, "slider track missing")
			local before = item.get()
			local sl = nil
			Win:On(el.id, "Changed", function(v) sl = v end)
			MOCK.fire(track, "InputBegan", MOCK.input("MouseButton1"))
			MOCK.fire(game:GetService("UserInputService"), "InputEnded", MOCK.input("MouseButton1"))
			assert(sl ~= nil, "slider drag did not fire Changed")
			assert(item.get() ~= before or (tonumber(el.props.min) or 0) == (tonumber(el.props.max) or 100), "slider value did not move")
			if el.bind then assert(Win.Config[el.bind] == item.get(), "slider binding not written") end
			stats.values = stats.values + 1
		elseif el.type == "progress" then
			Win:SetValue(el.id, 50)
			assert(item.get() == 50, "progress SetValue failed")
			stats.values = stats.values + 1
		elseif el.type == "checkbox" then
			local before = item.get()
			MOCK.fire(item.frame, "InputBegan", MOCK.input("MouseButton1"))
			assert(item.get() == not before, "checkbox did not flip")
			if el.bind then assert(Win.Config[el.bind] == item.get(), "checkbox binding not written") end
			stats.values = stats.values + 1
		elseif el.type == "radiogroup" or el.type == "segmented" then
			local container = el.type == "segmented" and item.frame:FindFirstChild("Seg") or item.frame
			assert(container, "radio/segmented container missing")
			local opt2 = container:FindFirstChild("Opt2") or container:FindFirstChild("Opt1")
			assert(opt2, "radio/segmented option missing")
			local picked = nil
			Win:On(el.id, "Changed", function(v) picked = v end)
			MOCK.fire(opt2, "MouseButton1Click")
			assert(picked ~= nil, el.type .. " did not fire Changed")
			assert(item.get() == picked, el.type .. " value mismatch")
			if el.bind then assert(Win.Config[el.bind] == picked, el.type .. " binding not written") end
			stats.fired = stats.fired + 1
		elseif el.type == "multiselect" then
			local box = item.frame:FindFirstChild("Box")
			assert(box, "multiselect box missing")
			MOCK.fire(box, "MouseButton1Click")
			local list = item.frame.Parent:FindFirstChild(el.id .. "_List")
			assert(list, "multiselect list not built")
			local scroll = list:FindFirstChildOfClass("ScrollingFrame")
			local opt = scroll:FindFirstChild("Opt1") or scroll:FindFirstChild("Opt2")
			assert(opt, "multiselect option missing")
			local picked = nil
			Win:On(el.id, "Changed", function(v) picked = v end)
			MOCK.fire(opt, "MouseButton1Click")
			assert(type(picked) == "table", "multiselect did not emit a table")
			local got = item.get()
			assert(type(got) == "table" and #got >= 1, "multiselect get() empty")
			if el.bind then assert(type(Win.Config[el.bind]) == "table", "multiselect binding not a table") end
			stats.fired = stats.fired + 1
		elseif el.type == "tags" then
			local strip = item.frame:FindFirstChild("Strip")
			assert(strip, "tags strip missing")
			local tag1 = strip:FindFirstChild("Tag1")
			assert(tag1, "tags chip missing")
			local picked = nil
			Win:On(el.id, "Changed", function(v) picked = v end)
			MOCK.fire(tag1, "MouseButton1Click")
			assert(picked ~= nil, "tags did not fire Changed")
			if el.bind then assert(Win.Config[el.bind] ~= nil, "tags binding not written") end
			stats.fired = stats.fired + 1
		elseif el.type == "stepper" then
			local plus = item.frame:FindFirstChild("Plus")
			assert(plus, "stepper plus button missing")
			local before = item.get()
			local picked = nil
			Win:On(el.id, "Changed", function(v) picked = v end)
			MOCK.fire(plus, "MouseButton1Click")
			assert(picked ~= nil and picked ~= before, "stepper did not change value")
			assert(item.get() == picked, "stepper value mismatch")
			if el.bind then assert(Win.Config[el.bind] == picked, "stepper binding not written") end
			stats.fired = stats.fired + 1
		elseif el.type == "rating" then
			local star1 = item.frame:FindFirstChild("Star1")
			assert(star1, "rating star missing")
			local picked = nil
			Win:On(el.id, "Changed", function(v) picked = v end)
			MOCK.fire(star1, "MouseButton1Click")
			assert(picked == 1 and item.get() == 1, "rating did not set to 1")
			if el.bind then assert(Win.Config[el.bind] == 1, "rating binding not written") end
			stats.fired = stats.fired + 1
		elseif el.type == "search" then
			local inner = item.frame:FindFirstChild("Box")
			local tb = inner and inner:FindFirstChildOfClass("TextBox")
			assert(tb, "search TextBox missing")
			tb.Text = "query"
			MOCK.fire(tb, "FocusLost", true)
			assert(item.get() == "query", "search FocusLost did not commit")
			if el.bind then assert(Win.Config[el.bind] == "query", "search binding not written") end
			stats.values = stats.values + 1
		elseif el.type == "promo" then
			local btn = item.frame:FindFirstChild("PromoBtn")
			assert(btn, "promo button missing")
			local hits = 0
			Win:On(el.id, "Click", function() hits = hits + 1 end)
			MOCK.fire(btn, "MouseButton1Click")
			assert(hits == 1, "promo button did not fire Click")
			stats.fired = stats.fired + 1
		elseif el.type == "codeblock" then
			local cb = item.frame:FindFirstChild("CopyBtn")
			assert(cb, "codeblock copy button missing")
			MOCK.fire(cb, "MouseButton1Click")
			stats.fired = stats.fired + 1
		elseif el.type == "console" or el.type == "chart" or el.type == "spinner" or el.type == "table" or el.type == "keyvalue" or el.type == "spacer" then
			stats.values = stats.values + 0 -- display-only, already verified as built
		end
	end
end
assert(clicked > 0, "no button clicks fired")
assert(toggled > 0, "no toggles flipped")

-- 5. interactive API
local slider = nil
for _, tab in ipairs(spec.tabs) do
	for _, item in ipairs(Win._pages[tab.id].items) do
		if item.el.type == "slider" then slider = item break end
	end
	if slider then break end
end
if slider then
	Win:SetValue(slider.el.id, 42)
	local got = Win:GetValue(slider.el.id)
	assert(type(got) == "number", "GetValue slider failed")
	local entry = Win:GetElement(slider.el.id)
	assert(entry and entry.Frame, "GetElement failed")
end

Win:Notify({ title = "Smoke", text = "notification path" })
Win:Notify("plain string notification")
Win:SetTitle("Smoke Test", "subtitle")
Win:SetAccent("#22d3ee")
assert(Win:GetVar(next(Win.Config) and next(Win.Config) or "") ~= nil or next(Win.Config) == nil, "GetVar failed")
Win:Minimize(true)
Win:Minimize(false)
Win:Hide()
assert(Win._visible == false)
Win:Show()
assert(Win._visible == true)
Win:Toggle()
Win:Toggle()
Win:Destroy()

print(string.format("SMOKE_OK elements=%d registered=%d anims=%d clicks=%d toggles=%d changed=%d", stats.elements, stats.registered, stats.anims, clicked, toggled, changed))
